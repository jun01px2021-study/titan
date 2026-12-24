// Auto slot (#1772) as a bulk job on a real database: only the confirmed
// copies are used, each once and with the XP a slot by hand pays, whatever
// happens to the copies or to the worker in between.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	AUTO_SLOT_NEVER,
	type AutoSlotRules,
} from "@hype/contracts/collection-auto-slot";
import {
	CollectionSlotModel,
	InventoryItemModel,
	LoadoutSlotModel,
	mongoose,
	ProfileModel,
	TradeItemModel,
	TradeOfferModel,
} from "@hype/db";

import { player } from "../../testing/contracts-hub-fixtures";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
// The reward handlers, as in the running server.
await import("../game");
const {
	expireClaim,
	jobRow,
	makeItem,
	mustClaim,
	ownedOf,
	pressKey,
	workOneGroup,
} = await import("../../testing/bulk-job-fixtures");
const { slotIntoCollection } = await import("../inventory/collection");
const { grantItems } = await import("../inventory/testing");
const { workJob } = await import("./engine");
const { startCollectionJob } = await import("./start");
const { runBulkJobs } = await import("./worker");

setDefaultTimeout(60_000);

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

type Owner = Awaited<ReturnType<typeof player>>;

const RULES: AutoSlotRules = { moreThan: 1, never: [...AUTO_SLOT_NEVER] };

/** `n` emotes the player has two copies of; the first of each is confirmed. */
async function seedPairs(owner: Owner, n: number) {
	const items = await Promise.all(
		Array.from({ length: n }, () =>
			makeItem({ price: 100, quality: "Rare", type: "Emote" })
		)
	);
	const copies: { id: string; itemId: string }[] = [];
	const spare: string[] = [];
	for (const { _id } of items) {
		// biome-ignore lint/performance/noAwaitInLoops: one after the other keeps the order
		const [first, second] = await grantItems(owner, _id, 2);
		copies.push({ id: String(first), itemId: String(_id) });
		spare.push(String(second));
	}
	return { copies, itemIds: items.map(({ _id }) => _id), spare };
}

const start = (
	owner: Owner,
	copies: { id: string; itemId: string }[],
	{ key = pressKey(), rules = RULES } = {}
) => startCollectionJob(owner, { copies, key, rules });

const bookOf = ({ userId }: Owner) =>
	CollectionSlotModel.countDocuments({ userId });

const xpOf = async ({ userId }: Owner) =>
	(await ProfileModel.findOne({ userId }).lean())?.score ?? 0;

/** The copies that are still in the backpack, of the given ones. */
const stillThere = async (ids: readonly string[]) =>
	(await InventoryItemModel.find({ _id: { $in: ids } }, { _id: 1 }).lean())
		.map(({ _id }) => String(_id))
		.toSorted();

async function slottedOf(id: string) {
	const row = await jobRow(id);
	if (row.detail?.kind !== "collection") {
		throw new Error("no collection detail");
	}
	return { detail: row.detail, row };
}

/** What a slot by hand of the same items pays another player. */
async function xpByHand(itemIds: readonly mongoose.Types.ObjectId[]) {
	const other = await player();
	const before = await xpOf(other);
	for (const itemId of itemIds) {
		// biome-ignore lint/performance/noAwaitInLoops: by hand it is one at a time
		const [copy] = await grantItems(other, itemId);
		await slotIntoCollection(other, String(copy));
	}
	return (await xpOf(other)) - before;
}

describe("what it slots", () => {
	test("each confirmed copy once, with the XP of a slot by hand", async () => {
		const owner = await player();
		const { copies, itemIds, spare } = await seedPairs(owner, 3);
		const before = await xpOf(owner);
		const { job, started } = await start(owner, copies);
		expect(started).toBe(true);
		expect(job).toMatchObject({ kind: "collection", total: 3 });
		await runBulkJobs();
		const { detail, row } = await slottedOf(job.id);
		expect(row).toMatchObject({ done: 3, status: "done", total: 3 });
		expect(detail.skipped).toEqual([]);
		const paid = (await xpOf(owner)) - before;
		expect(paid).toBeGreaterThan(0);
		expect(paid).toBe(await xpByHand(itemIds));
		expect(detail.xp).toBe(paid);
		expect(await bookOf(owner)).toBe(3);
		// Exactly the confirmed copies went into the book.
		expect(await stillThere(copies.map(({ id }) => id))).toEqual([]);
		expect(await stillThere(spare)).toEqual(spare.toSorted());
	});

	test("an item that is in the book already keeps its copy", async () => {
		const owner = await player();
		const { copies, itemIds, spare } = await seedPairs(owner, 1);
		await grantItems(owner, String(itemIds[0]));
		const { job } = await start(owner, copies);
		// By hand, while the job waits.
		await slotIntoCollection(owner, String(spare[0]));
		const before = await xpOf(owner);
		await runBulkJobs();
		const { detail, row } = await slottedOf(job.id);
		expect(row.failed).toMatchObject([{ code: "ALREADY_COLLECTED", count: 1 }]);
		expect(detail).toMatchObject({ skipped: [{}], xp: 0 });
		expect(await xpOf(owner)).toBe(before);
		expect(await ownedOf(owner.userId, itemIds)).toBe(2);
		expect(await bookOf(owner)).toBe(1);
	});

	test("never a copy of another player", async () => {
		const [owner, other] = [await player(), await player()];
		const { copies, itemIds } = await seedPairs(other, 1);
		const { job } = await start(owner, copies);
		await runBulkJobs();
		expect(await jobRow(job.id)).toMatchObject({ done: 0, status: "done" });
		expect(await ownedOf(other.userId, itemIds)).toBe(2);
		expect(await bookOf(owner)).toBe(0);
	});
});

describe("a copy that changes between the preview and the run", () => {
	/** Three confirmed copies; `change` happens to the second one. */
	async function runAfter(
		change: (owner: Owner, copy: { id: string; itemId: string }) => unknown
	) {
		const owner = await player();
		const { copies, itemIds, spare } = await seedPairs(owner, 3);
		const { job } = await start(owner, copies);
		const changed = copies[1] ?? { id: "", itemId: "" };
		await change(owner, changed);
		await runBulkJobs();
		const { detail, row } = await slottedOf(job.id);
		expect(row).toMatchObject({ done: 2, status: "done", total: 3 });
		// Skipped and named, and no other copy was used instead.
		expect(detail.skipped).toHaveLength(1);
		expect(detail.skipped[0]?.item.itemId).toBe(changed.itemId);
		expect(await bookOf(owner)).toBe(2);
		expect(await stillThere(spare)).toContain(spare[1] ?? "");
		expect(detail.xp).toBe(
			await xpByHand(itemIds.filter((id) => String(id) !== changed.itemId))
		);
		return { changed, code: row.failed[0]?.code };
	}

	test("gone from the backpack: listed, sold or traded away", async () => {
		const { code } = await runAfter((_, { id }) =>
			InventoryItemModel.deleteOne({ _id: id })
		);
		expect(code).toBe("ITEM_NOT_FOUND");
	});

	test("equipped", async () => {
		const { changed, code } = await runAfter((_, { id }) =>
			InventoryItemModel.updateOne({ _id: id }, { $set: { loadoutSlot: 12 } })
		);
		expect(code).toBe("AUTO_SLOT_EQUIPPED");
		expect(await stillThere([changed.id])).toEqual([changed.id]);
	});

	test("equipped as this exact copy in a loadout", async () => {
		const { code } = await runAfter(({ userId }, { id, itemId }) =>
			LoadoutSlotModel.create({ inventoryId: id, itemId, slot: 100, userId })
		);
		expect(code).toBe("AUTO_SLOT_EQUIPPED");
	});

	test("put into a trade offer", async () => {
		const { changed, code } = await runAfter(
			async ({ steamId, userId }, { id, itemId }) => {
				const partner = await player();
				const offer = await TradeOfferModel.create({
					partnerId: partner.userId,
					partnerSteamId: partner.steamId,
					senderId: userId,
					senderSteamId: steamId,
					status: "pending",
				});
				await TradeItemModel.create({
					inventoryItemId: id,
					itemId,
					ownerId: userId,
					tradeId: offer._id,
				});
			}
		);
		expect(code).toBe("AUTO_SLOT_TRADE");
		expect(await stillThere([changed.id])).toEqual([changed.id]);
	});

	test("the other copy went, so this one is the last", async () => {
		const owner = await player();
		const { copies, spare } = await seedPairs(owner, 1);
		const { job } = await start(owner, copies);
		await InventoryItemModel.deleteOne({ _id: spare[0] });
		await runBulkJobs();
		const { row } = await slottedOf(job.id);
		expect(row.failed).toMatchObject([{ code: "AUTO_SLOT_FEW", count: 1 }]);
		expect(await stillThere([copies[0]?.id ?? ""])).toHaveLength(1);
	});
});

describe("never twice", () => {
	/** Everything of `seedPairs(owner, n)` was slotted once and paid once. */
	async function expectOnce(
		owner: Owner,
		jobId: string,
		{ itemIds, spare }: Awaited<ReturnType<typeof seedPairs>>,
		before: number
	) {
		const n = itemIds.length;
		const { detail, row } = await slottedOf(jobId);
		expect(row).toMatchObject({ done: n, status: "done", total: n });
		expect(detail.skipped).toEqual([]);
		expect(await bookOf(owner)).toBe(n);
		expect(await ownedOf(owner.userId, itemIds)).toBe(n);
		expect(await stillThere(spare)).toEqual(spare.toSorted());
		const paid = (await xpOf(owner)) - before;
		expect(detail.xp).toBe(paid);
		expect(paid).toBe(await xpByHand(itemIds));
	}

	test("the same press again is the same job", async () => {
		const owner = await player();
		const seeded = await seedPairs(owner, 2);
		const before = await xpOf(owner);
		const key = pressKey();
		const first = await start(owner, seeded.copies, { key });
		const again = await start(owner, seeded.copies, { key });
		expect(again.job.id).toBe(first.job.id);
		await runBulkJobs();
		// Also once it has ended.
		const late = await start(owner, seeded.copies, { key });
		expect(late.job.id).toBe(first.job.id);
		await runBulkJobs();
		await expectOnce(owner, first.job.id, seeded, before);
	});

	test("a second start while one runs starts nothing", async () => {
		const owner = await player();
		const seeded = await seedPairs(owner, 2);
		const before = await xpOf(owner);
		const first = await start(owner, seeded.copies);
		const second = await start(owner, seeded.copies);
		expect(second).toMatchObject({ job: { id: first.job.id }, started: false });
		await runBulkJobs();
		await expectOnce(owner, first.job.id, seeded, before);
	});

	test("a worker that died is picked up where it stopped", async () => {
		const owner = await player();
		const seeded = await seedPairs(owner, 4);
		const before = await xpOf(owner);
		const { job } = await start(owner, seeded.copies);
		await workOneGroup();
		const dead = await mustClaim();
		await expireClaim(job.id);
		await runBulkJobs();
		// The first worker wakes up again with its old view of the job.
		await workJob(dead);
		await expectOnce(owner, job.id, seeded, before);
	});

	test("two workers on one job at once", async () => {
		const owner = await player();
		const seeded = await seedPairs(owner, 4);
		const before = await xpOf(owner);
		const { job } = await start(owner, seeded.copies);
		const slow = await mustClaim();
		await expireClaim(job.id);
		await Promise.all([workJob(slow), runBulkJobs()]);
		await runBulkJobs();
		await expectOnce(owner, job.id, seeded, before);
	});
});
