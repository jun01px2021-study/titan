// Taking many items out of the collection book (#1821) as a bulk job on a real
// database: each entry gives its copy back once, whatever happens to the
// worker, and an entry without a copy is skipped with the reason.
import {
	afterAll,
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	CollectionSlotModel,
	InventoryItemModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import { player } from "../../testing/contracts-hub-fixtures";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
await import("../game");
const { expireClaim, jobRow, makeItem, mustClaim, pressKey, workOneGroup } =
	await import("../../testing/bulk-job-fixtures");
const { autoSlotPreview } = await import("../inventory/auto-slot");
const { slotIntoCollection } = await import("../inventory/collection");
const { grantItems } = await import("../inventory/testing");
const { workJob } = await import("./engine");
const { startTakeOutJob } = await import("./start");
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

/** `n` emotes in the player's book: the copies and their entries. */
async function seedBook(owner: Owner, n: number) {
	const copies: string[] = [];
	for (let i = 0; i < n; i += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: by hand it is one at a time
		const item = await makeItem({ price: 100, quality: "Rare", type: "Emote" });
		const [copy] = await grantItems(owner, item._id);
		await slotIntoCollection(owner, String(copy));
		copies.push(String(copy));
	}
	const slots = await CollectionSlotModel.find({ userId: owner.userId }).lean();
	return {
		copies: copies.toSorted(),
		ids: slots.map(({ _id }) => String(_id)),
	};
}

const start = (owner: Owner, ids: string[], key = pressKey()) =>
	startTakeOutJob(owner, { ids, key });

const backpackOf = async ({ userId }: Owner) =>
	(await InventoryItemModel.find({ userId }, { _id: 1 }).lean())
		.map(({ _id }) => String(_id))
		.toSorted();

const xpOf = async ({ userId }: Owner) =>
	(await ProfileModel.findOne({ userId }).lean())?.score ?? 0;

test("the chosen copies come back, the others and the XP stay", async () => {
	const owner = await player();
	const { copies, ids } = await seedBook(owner, 3);
	const xp = await xpOf(owner);
	const { job, started } = await start(owner, ids.slice(0, 2));
	expect(started).toBe(true);
	expect(job).toMatchObject({ kind: "takeout", total: 2 });
	await runBulkJobs();
	expect(await jobRow(job.id)).toMatchObject({ done: 2, status: "done" });
	const back = await backpackOf(owner);
	expect(back).toHaveLength(2);
	expect(copies).toEqual(expect.arrayContaining(back));
	expect(
		await CollectionSlotModel.countDocuments({ userId: owner.userId })
	).toBe(1);
	expect(await xpOf(owner)).toBe(xp);
});

test("an old entry is skipped with the reason, the rest is done", async () => {
	const owner = await player();
	const { copies, ids } = await seedBook(owner, 1);
	const item = await makeItem({ quality: "Rare", type: "Emote" });
	const old = await CollectionSlotModel.create({
		itemId: item._id,
		steamId: owner.steamId,
		userId: owner.userId,
	});
	const { job } = await start(owner, [String(old._id), ...ids]);
	await runBulkJobs();
	const row = await jobRow(job.id);
	expect(row).toMatchObject({ done: 1, status: "done", total: 2 });
	expect(row.failed).toMatchObject([{ code: "NO_COPY_KEPT", count: 1 }]);
	expect(await backpackOf(owner)).toEqual(copies);
});

test("never an entry of another player", async () => {
	const [owner, other] = [await player(), await player()];
	const { ids } = await seedBook(other, 1);
	const { job } = await start(owner, ids);
	await runBulkJobs();
	expect(await jobRow(job.id)).toMatchObject({ done: 0, status: "done" });
	expect(await backpackOf(owner)).toEqual([]);
	expect(
		await CollectionSlotModel.countDocuments({ userId: other.userId })
	).toBe(1);
});

test("the same press again is the same job", async () => {
	const owner = await player();
	const { copies, ids } = await seedBook(owner, 2);
	const key = pressKey();
	const first = await start(owner, ids, key);
	expect((await start(owner, ids, key)).job.id).toBe(first.job.id);
	await runBulkJobs();
	expect((await start(owner, ids, key)).job.id).toBe(first.job.id);
	await runBulkJobs();
	expect(await backpackOf(owner)).toEqual(copies);
});

test("two workers on one job give each copy once", async () => {
	const owner = await player();
	const { copies, ids } = await seedBook(owner, 4);
	const { job } = await start(owner, ids);
	await workOneGroup();
	const dead = await mustClaim();
	await expireClaim(job.id);
	await Promise.all([workJob(dead), runBulkJobs()]);
	await runBulkJobs();
	expect(await jobRow(job.id)).toMatchObject({ done: 4, status: "done" });
	expect(await backpackOf(owner)).toEqual(copies);
});

test("Auto slot leaves out a section that needs no slotting", async () => {
	const owner = await player();
	// 2600 is a Killing Camp 2018 item.
	const camp = await StoreItemModel.create({
		legacyId: 2600,
		name: "Camp Badge",
		quality: "Rare",
		type: "Miscellaneous",
	});
	const { _id } = await makeItem({
		price: 100,
		quality: "Rare",
		type: "Emote",
	});
	const [campCopy] = await grantItems(owner, camp._id);
	await grantItems(owner, _id);
	const { copies, sections } = await autoSlotPreview(owner, {
		moreThan: 0,
		never: [],
		order: "lowest",
		qualities: null,
		sections: null,
	});
	expect(copies.map(({ item }) => item.itemId)).toEqual([String(_id)]);
	expect(sections.map(({ key }) => key)).not.toContain("killing-camp-2018");
	// By hand it still goes in.
	await slotIntoCollection(owner, String(campCopy));
	expect(
		await CollectionSlotModel.countDocuments({ userId: owner.userId })
	).toBe(1);
});
