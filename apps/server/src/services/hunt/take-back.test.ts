// A Hunt Card stays with somebody who plays (#2027): the notice, the day the
// card goes back into play, and everything that keeps it where it is. Where a
// card can be held is in ./take-back-places.test.ts.
//
// Run: bun test src/services/hunt/take-back.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	AccountModel,
	BanModel,
	GamePlaytimeDayModel,
	HuntCardModel,
	HuntModel,
	InventoryItemModel,
	ItemHistoryModel,
	mongoose,
	NotificationModel,
	ServerLogModel,
	SupportRelayModel,
} from "@hype/db";

import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { cancelHunt } from "./admin";
import {
	cardRow,
	findCard,
	HUNT_TEST_MODELS,
	handOver,
	huntRow,
	later,
	look,
	makePlayer,
	makeServer,
	type Player,
	play,
	runHunt,
	STAFF,
	setLive,
	setRun,
} from "./hunt.fixtures";
import { MINUTE_MS } from "./hunts";
import { huntNews } from "./news";
import { previewReturns, takeBack } from "./take-back";
import { myHunt } from "./view";
import { watchCards } from "./watch";

const PUT_BACK = /put the Scout Card of hunt 1 back into play/u;
const BANNED = /\(banned\)/u;

setDefaultTimeout(30_000);

const DAY = 24 * 60 * MINUTE_MS;
const QUIET = { back: 0, due: 0, warned: 0 };

let sam: Player;
let kim: Player;
let server: string;
/** When Sam found the Scout Card. */
let found: Date;
let serial: number;

const holderOf = async (copy = serial): Promise<string | null> => {
	const row = await InventoryItemModel.findOne({ serial: copy }).lean();
	return row ? String(row.userId) : null;
};

const notes = (player: Player, type: string) =>
	NotificationModel.find({ recipientId: player.userId, type }).lean();

/** The minute job, `days` after the card was found. */
const day = (days: number, more: Partial<Parameters<typeof look>[1]> = {}) =>
	look(later(found, days), { server, ...more });

/** The job ran a minute before `at`, our server is up and others play. */
async function minuteBefore(at: Date): Promise<void> {
	await HuntModel.updateOne(
		{ number: 1 },
		{ $set: { tickAt: new Date(at.getTime() - MINUTE_MS) } }
	);
	await setLive(server, { lastSeenAt: at });
	await play(kim.steamId, at, 1);
}

beforeAll(async () => {
	await setupGameTests(HUNT_TEST_MODELS);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	sam = await makePlayer("76561198358700101");
	kim = await makePlayer("76561198358700102");
	server = await makeServer();
	await runHunt();
	await setRun({ returns: true });
	serial = await findCard(sam, 1);
	found = (await cardRow(1)).foundAt ?? new Date();
	expect(await day(0.001)).toEqual(QUIET);
});

describe("a holder who stopped playing", () => {
	test("gets a notice after 4 days with the date, on Discord too", async () => {
		await AccountModel.collection.insertOne({
			accountId: "discord-sam",
			createdAt: new Date(),
			messageMe: true,
			providerId: "discord",
			updatedAt: new Date(),
			userId: sam.userId,
		});
		expect(await day(3.9)).toEqual(QUIET);
		expect(await day(4.01)).toEqual({ ...QUIET, warned: 1 });
		expect(await day(4.02)).toEqual(QUIET);
		const [note, ...more] = await notes(sam, "hunt.card.leaves");
		expect(more).toEqual([]);
		expect(note?.title).toBe("Play to keep your Scout Card");
		const leaves = later(found, 7);
		expect(note?.message).toContain(
			`${leaves.getUTCDate()} ${leaves.toLocaleString("en-GB", { month: "long", timeZone: "UTC" })}`
		);
		const sent = await SupportRelayModel.find().lean();
		expect(sent.map(({ channel, target }) => [channel, target])).toEqual([
			["discord", "discord-sam"],
		]);
		expect((await myHunt(sam.userId, later(found, 5))).leaves).toEqual([
			{ at: leaves.toISOString(), card: 1 },
		]);
	});

	test("loses the card after 7 days, and anybody can find it again", async () => {
		await day(4.01);
		expect(await day(6.99)).toEqual(QUIET);
		expect(await day(7.01)).toEqual({ back: 1, due: 1, warned: 0 });
		expect(await holderOf()).toBeNull();
		const row = await cardRow(1);
		expect(row).toMatchObject({ foundBy: null, serial: null, watch: null });
		expect((await huntRow()).state).toBe("running");
		expect(
			await ItemHistoryModel.findOne({ serial }).sort({ seq: -1 }).lean()
		).toMatchObject({
			event: "revoked",
			location: "gone",
			via: "hunt-return",
		});
		expect(
			await ServerLogModel.countDocuments({
				message: PUT_BACK,
				name: "The Hunt",
			})
		).toBe(1);
		expect(await notes(sam, "hunt.card.left")).toHaveLength(1);
		// One line for everybody, without the player's name.
		const news = await huntNews(await huntRow(), [row], later(found, 7.011));
		expect(news.map(({ text }) => text)).toEqual([
			"The Scout Card is back in play.",
		]);
		// The next minute finds nothing more to do.
		expect(await day(7.02)).toEqual(QUIET);
	});

	test("keeps it by playing 10 minutes, also at the last moment", async () => {
		await day(4.01);
		await play(sam.steamId, later(found, 6), 9);
		expect(await day(6.5)).toEqual(QUIET);
		expect((await cardRow(1)).watch?.warnedAt).not.toBeNull();
		const at = later(found, 7.01);
		await minuteBefore(at);
		const { due, hunt } = await watchCards(at);
		expect(due).toHaveLength(1);
		// The tenth minute comes in between the look and the return.
		await play(sam.steamId, at, 1);
		if (!(due[0] && hunt)) {
			throw new Error("nothing is due");
		}
		expect(await takeBack(hunt._id, due[0], at)).toBe(false);
		expect(await holderOf()).toBe(String(sam.userId));
		expect(await day(7.02)).toEqual(QUIET);
		expect((await cardRow(1)).watch).toMatchObject({ warnedAt: null });
		// From here the days count again.
		expect(await day(10.9)).toEqual(QUIET);
		expect(await day(11.1)).toEqual({ ...QUIET, warned: 1 });
	});

	test("two runs at once warn once and take the card once", async () => {
		const at = later(found, 4.01);
		await minuteBefore(at);
		const twice = await Promise.all([watchCards(at), watchCards(at)]);
		expect(twice.filter((run) => run.hunt !== null)).toHaveLength(1);
		expect(await notes(sam, "hunt.card.leaves")).toHaveLength(1);

		const then = later(found, 8);
		await minuteBefore(then);
		const { due, hunt } = await watchCards(then);
		const [card] = due;
		if (!(card && hunt)) {
			throw new Error("nothing is due");
		}
		const done = await Promise.all([
			takeBack(hunt._id, card, then),
			takeBack(hunt._id, card, then),
		]);
		expect(done.filter(Boolean)).toHaveLength(1);
		expect(
			await ItemHistoryModel.countDocuments({ event: "revoked", serial })
		).toBe(1);
		expect(await notes(sam, "hunt.card.left")).toHaveLength(1);
		expect((await huntRow()).returns).toBe(1);
	});

	test("nothing happens while the switch is off, and later a day is left", async () => {
		await setRun({ returns: false });
		expect(await day(8)).toEqual(QUIET);
		expect(await notes(sam, "hunt.card.leaves")).toEqual([]);
		expect((await myHunt(sam.userId, later(found, 8))).leaves).toEqual([]);
		await setRun({ returns: true });
		expect(await day(9)).toEqual({ ...QUIET, warned: 1 });
		expect(await day(9.9)).toEqual(QUIET);
		expect(await day(10.1)).toMatchObject({ back: 1 });
	});
});

describe("a new holder", () => {
	test("has 48 hours, but no new 7 days", async () => {
		await day(4.01);
		await handOver(serial, kim);
		expect(await day(6.5)).toEqual({ ...QUIET, warned: 1 });
		expect(await notes(kim, "hunt.card.leaves")).toHaveLength(1);
		expect(await day(7.5)).toEqual(QUIET);
		expect(await day(8.4)).toEqual(QUIET);
		expect(await day(8.6)).toMatchObject({ back: 1 });
		expect(await holderOf()).toBeNull();
	});

	test("who gives it back does not start new hours", async () => {
		await day(4.01);
		await handOver(serial, kim);
		await day(6.5);
		await handOver(serial, sam);
		expect(await day(8.4)).toMatchObject({ back: 0 });
		expect(await day(8.6)).toMatchObject({ back: 1 });
	});

	test("who plays keeps it", async () => {
		await day(4.01);
		await handOver(serial, kim);
		await day(5);
		await play(kim.steamId, later(found, 6), 10);
		expect(await day(6.1)).toEqual(QUIET);
		expect(await day(9)).toEqual(QUIET);
		expect(await holderOf()).toBe(String(kim.userId));
	});
});

describe("a banned holder", () => {
	test("loses the card at once", async () => {
		await BanModel.create({
			permanent: true,
			reason: "Aimbot",
			steamId: sam.steamId,
		});
		expect(await day(0.1)).toEqual({ back: 1, due: 1, warned: 0 });
		expect(await holderOf()).toBeNull();
		expect(await ServerLogModel.countDocuments({ message: BANNED })).toBe(1);
	});

	test("keeps it when the ban was lifted in between", async () => {
		const ban = await BanModel.create({
			permanent: true,
			reason: "Aimbot",
			steamId: sam.steamId,
		});
		const hunt = await huntRow();
		await BanModel.updateOne(
			{ _id: ban._id },
			{ $set: { revokedAt: new Date() } }
		);
		const card = await cardRow(1);
		expect(await takeBack(hunt._id, { card, why: "banned" })).toBe(false);
		expect(await holderOf()).toBe(String(sam.userId));
	});
});

describe("time and data that do not count", () => {
	test("days our servers were away move the dates", async () => {
		await day(1);
		// Nothing ran for two days.
		expect(await day(3, { gapMs: 2 * DAY })).toEqual(QUIET);
		expect(await day(5.9)).toEqual(QUIET);
		expect(await day(6.1)).toEqual({ ...QUIET, warned: 1 });
		expect(await day(8.9)).toEqual(QUIET);
		expect(await day(9.1)).toMatchObject({ back: 1 });
	});

	test("minutes without any server of ours count as away", async () => {
		await day(1, { server: null });
		expect((await huntRow()).downMs).toBe(MINUTE_MS);
		await day(1.1);
		expect((await huntRow()).downMs).toBe(MINUTE_MS);
	});

	test("without readable play time the card stays", async () => {
		await play(sam.steamId, later(found, 1), 20);
		await day(1);
		await day(5.1);
		// The row that was counted from is gone.
		await GamePlaytimeDayModel.deleteMany({ steamId: sam.steamId });
		expect(await day(9)).toEqual(QUIET);
		expect(await holderOf()).toBe(String(sam.userId));
		const { cards } = await previewReturns(later(found, 9));
		expect(cards).toHaveLength(1);
		expect(cards[0]).toMatchObject({ card: 1, due: false, leavesAt: null });
	});

	test("when no play comes in at all, nobody is warned or loses a card", async () => {
		expect(await day(4.01, { counted: false })).toEqual(QUIET);
		await day(4.02);
		expect(await day(8, { counted: false })).toEqual(QUIET);
		expect(await holderOf()).toBe(String(sam.userId));
	});
});

describe("after the hunt", () => {
	test("everybody keeps their cards", async () => {
		await day(4.01);
		const hunt = await huntRow();
		const card = await cardRow(1);
		await cancelHunt(STAFF, 1);
		expect(await day(8)).toEqual(QUIET);
		expect(
			await takeBack(hunt._id, { card, why: "idle" }, later(found, 8))
		).toBe(false);
		expect(await holderOf()).toBe(String(sam.userId));
		expect(await previewReturns(later(found, 8))).toEqual({ cards: [] });
	});

	test("a card of an older hunt is safe while the next one runs", async () => {
		await cancelHunt(STAFF, 1);
		await runHunt();
		expect(await day(9)).toEqual(QUIET);
		expect(await holderOf()).toBe(String(sam.userId));
	});
});

describe("the dry run", () => {
	test("says what would go back, and writes nothing", async () => {
		await setRun({ returns: false });
		const kept = await findCard(kim, 2);
		await day(0.002);
		await play(kim.steamId, later(found, 8), 30);
		await day(8);
		const all = () =>
			Promise.all([
				HuntModel.find().lean(),
				HuntCardModel.find().lean(),
				InventoryItemModel.find().lean(),
				mongoose.connection.collection("notifications").countDocuments(),
			]);
		const before = JSON.stringify(await all());
		const at = later(found, 8.01);
		const { cards } = await previewReturns(at);
		expect(JSON.stringify(await all())).toBe(before);
		expect(
			cards.map(({ card, due, holder }) => [card, due, holder?.steamId])
		).toEqual([
			[1, false, sam.steamId],
			[2, false, kim.steamId],
		]);
		// Sam still gets a day's notice first.
		expect(cards[0]).toMatchObject({
			leavesAt: later(at, 1).toISOString(),
			place: "inventory",
			warnedAt: null,
		});
		expect(new Date(cards[1]?.leavesAt ?? 0) > later(found, 14)).toBe(true);

		await setRun({ returns: true });
		await day(8.02);
		// Late in the evening (UTC) 8.02 and 9.1 lie two dates apart. Without play
		// on the later one, play time does not count and every card stays.
		await play(kim.steamId, later(found, 9.1), 1);
		const next = (await previewReturns(later(found, 9.1))).cards;
		expect(next.map((card) => card.due)).toEqual([true, false]);
		expect(await holderOf()).toBe(String(sam.userId));
		expect(await holderOf(kept)).toBe(String(kim.userId));
	});
});
