// The live job layer end to end (local replica set): the scheduler's job
// change stream arms records and triggers runs, the dispatcher runs them at
// the due time. No cron schedule runs here, so whatever happens comes from
// the queue.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import {
	BankItemModel,
	DelayedJobModel,
	EventModel,
	GameRevCursorModel,
	GiveawayModel,
	InventoryItemModel,
	JobRunModel,
	mongoose,
	NotificationModel,
	ServerLiveModel,
} from "@hype/db";

import { createGiveaway } from "../services/casino/giveaway";
import { joinGiveaway } from "../services/casino/giveaway-join";
import {
	clearCollections,
	makeStakeItems,
	makeUser,
	setupTestDb,
} from "../services/casino/test-helpers";
import { seedLive } from "../services/servers/live-state/testing";
import { job as drawGiveaways } from "./draw-giveaways";
import { type LiveJobs, startLiveJobs } from "./live";
import { QUEUE_SAFETY_WAKE_MS } from "./queue/dispatcher";
import { DUE_MARGIN_MS } from "./stream/arming";
import { seedingTransitions, TRIGGER_KEY } from "./stream/triggers";
import { fireTogether, queueRows, until } from "./test-helpers";

setupTestDb("jobs_live");

let live: LiveJobs;

beforeAll(async () => {
	await GameRevCursorModel.deleteMany({});
	live = await startLiveJobs();
	await until(() => live.streamState() === "running", 10_000, "the job stream");
	// The fresh start asks each trigger job for one catch-up run: let them pass.
	await until(
		async () => (await DelayedJobModel.countDocuments({})) === 0,
		15_000,
		"the catch-up runs"
	);
	await live.dispatcher.idle();
}, 60_000);

afterAll(async () => {
	await live.close();
}, 30_000);

beforeEach(async () => {
	await clearCollections();
	await EventModel.collection.deleteMany({});
});

describe("delayed jobs from the job stream", () => {
	test("a giveaway is drawn right after its end, woken by its own update", async () => {
		const host = await makeUser();
		const items = await makeStakeItems(host, [100]);
		const g = await createGiveaway(host, {
			itemIds: items,
			durationSec: 3600,
			maxEntries: 0,
			message: "",
			title: "Ends soon",
		});
		// The dispatcher sleeps for minutes; only the stream can wake it in time.
		expect(QUEUE_SAFETY_WAKE_MS).toBeGreaterThan(60_000);
		const endsAt = new Date(Date.now() + 1500);
		await GiveawayModel.updateOne({ _id: g.id }, { $set: { endsAt } });
		await until(
			async () =>
				(await GiveawayModel.findById(g.id).lean())?.status === "ended",
			10_000,
			"the draw"
		);
		const run = await JobRunModel.findOne({ name: "draw-giveaways" }).lean();
		expect(run?.lastRunAt?.getTime()).toBeGreaterThanOrEqual(
			endsAt.getTime() + DUE_MARGIN_MS - 50
		);
		expect((await GiveawayModel.findById(g.id).lean())?.returnedToHost).toBe(
			true
		);
		await until(async () => (await queueRows("draw-giveaways")).length === 0);
	}, 20_000);

	test("1,200 items go to the winner when the time runs out, each one once", async () => {
		const host = await makeUser();
		const entrants = [await makeUser(), await makeUser(), await makeUser()];
		const items = await makeStakeItems(
			host,
			Array.from({ length: 1200 }, () => 100)
		);
		const defs = (
			await InventoryItemModel.find({ _id: { $in: items } }, { itemId: 1 })
		).map((row) => String(row.itemId));
		const g = await createGiveaway(host, {
			itemIds: items,
			durationSec: 3600,
			maxEntries: 0,
			message: "",
			title: "Big one",
		});
		expect(await InventoryItemModel.countDocuments({})).toBe(0);
		for (const entrant of entrants) {
			// biome-ignore lint/performance/noAwaitInLoops: one entry after another
			await joinGiveaway(entrant, g.id);
		}
		await GiveawayModel.updateOne(
			{ _id: g.id },
			{ $set: { endsAt: new Date(Date.now() + 1500) } }
		);
		await until(
			async () =>
				(await GiveawayModel.findById(g.id).lean())?.status === "ended",
			20_000,
			"the draw"
		);
		const prizes = async () =>
			(await InventoryItemModel.find({}).sort({ _id: 1 }).lean()).map(
				(row) => ({
					copies: row.quantity,
					id: String(row._id),
					item: String(row.itemId),
					owner: String(row.userId),
				})
			);
		const done = await GiveawayModel.findById(g.id).lean();
		const winner = String(done?.winnerId);
		expect(entrants.map((entrant) => entrant.id)).toContain(winner);
		const won = await prizes();
		expect(won.map((row) => row.item).sort()).toEqual([...defs].sort());
		expect(new Set(won.map((row) => row.owner))).toEqual(new Set([winner]));
		expect(new Set(won.map((row) => row.copies))).toEqual(new Set([1]));
		expect(
			await BankItemModel.countDocuments({ deleted: false, locked: true })
		).toBe(0);

		// The hourly backstop and a second run find nothing left to hand out.
		await until(async () => (await queueRows("draw-giveaways")).length === 0);
		await fireTogether(drawGiveaways);
		expect(await prizes()).toEqual(won);
		expect(
			await NotificationModel.countDocuments({ type: "casino.giveaway.won" })
		).toBe(1);
	}, 60_000);

	test("an event edit moves its report and reminder rows; deleting it cancels them", async () => {
		const startAt = new Date(Date.now() + 2 * 3_600_000);
		const { insertedId } = await EventModel.collection.insertOne({
			deleted: false,
			pending: false,
			startAt,
			title: "Raid",
		});
		const runAts = async () =>
			(
				await DelayedJobModel.find({ key: String(insertedId) })
					.sort({ name: 1 })
					.lean()
			).map((r) => [r.name, r.runAt.getTime()]);
		await until(async () => (await runAts()).length === 5);
		expect(await runAts()).toEqual([
			["event-report", startAt.getTime() + DUE_MARGIN_MS],
			["event-report-30min", startAt.getTime() - 30 * 60_000 + DUE_MARGIN_MS],
			["event-report-5min", startAt.getTime() - 5 * 60_000 + DUE_MARGIN_MS],
			["event-report-hourly", startAt.getTime() - 60 * 60_000 + DUE_MARGIN_MS],
			["push-event-reminders", startAt.getTime() - 30 * 60_000 + DUE_MARGIN_MS],
		]);
		const moved = new Date(startAt.getTime() + 3_600_000);
		await EventModel.collection.updateOne(
			{ _id: insertedId },
			{ $set: { startAt: moved } }
		);
		await until(
			async () => (await runAts())[0]?.[1] === moved.getTime() + DUE_MARGIN_MS
		);
		await EventModel.collection.updateOne(
			{ _id: insertedId },
			{ $set: { deleted: true } }
		);
		await until(async () => (await runAts()).length === 0);
	});
});

describe("event triggers", () => {
	test("a notification insert runs push-dispatch at once (no cron)", async () => {
		const before =
			(await JobRunModel.findOne({ name: "push-dispatch" }).lean())?.runCount ??
			0;
		const n = await NotificationModel.create({
			message: "hello",
			recipientId: new mongoose.Types.ObjectId(),
			title: "Test",
			type: "test.live",
		});
		// The dispatch claims the row (clears `push`) within the trigger delay.
		await until(
			async () =>
				(await NotificationModel.findById(n._id).lean())?.push !== true,
			8000,
			"push-dispatch"
		);
		// The claim happens inside the run: wait for that run to write its end.
		const runRecord = () =>
			JobRunModel.findOne({ name: "push-dispatch" }).lean();
		await until(
			async () => (await runRecord())?.lastStatus !== "running",
			8000,
			"the push-dispatch run to finish"
		);
		const after = await runRecord();
		expect(after?.runCount ?? 0).toBeGreaterThan(before);
		expect(after?.lastStatus).toBe("ok");
		await until(
			async () =>
				(await DelayedJobModel.countDocuments({
					key: TRIGGER_KEY,
					name: "push-dispatch",
				})) === 0
		);
	});

	test("seeding alerts fire on the transition into the seeding state only", async () => {
		const fires = seedingTransitions();
		const serverId = new mongoose.Types.ObjectId();
		const beat = async (players: number, locked = false) => {
			await seedLive(serverId, { locked, map: "pl_upward", players });
			const doc = await ServerLiveModel.findOne({ serverId }).lean();
			return fires([{ _id: { t: players }, documentKey: { _id: doc?._id } }]);
		};
		// Seeding = 2 to 4 humans on a non-MvM map (isSeedingAlertState).
		expect(await beat(0)).toBe(false);
		expect(await beat(2)).toBe(true);
		// Still seeding: no new run per change.
		expect(await beat(3)).toBe(false);
		// Filled up, then seeding again: fires again.
		expect(await beat(24)).toBe(false);
		expect(await beat(4)).toBe(true);
		// Nobody can join a locked server; open again, it is worth an alert.
		expect(await beat(4, true)).toBe(false);
		expect(await beat(4)).toBe(true);
	});

	test("a heartbeat that starts to fill a server runs push-seeding-alerts (no cron)", async () => {
		const runs = async () =>
			(await JobRunModel.findOne({ name: "push-seeding-alerts" }).lean())
				?.runCount ?? 0;
		const before = await runs();
		const serverId = new mongoose.Types.ObjectId();
		await seedLive(serverId, { map: "pl_upward", players: 0 });
		await seedLive(serverId, { map: "pl_upward", players: 3 });
		await until(
			async () => (await runs()) > before,
			10_000,
			"push-seeding-alerts"
		);
	}, 20_000);
});
