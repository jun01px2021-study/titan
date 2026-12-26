// Many eggs at once (#1997) on a real database: every egg is used once and gave
// one pet of its own, also when a worker dies half way, when two work on one
// job and when a press is sent four times; wrapped eggs stay as they are and a
// hold goes over to the pet.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { PET_EGG_ITEM_TYPE } from "@hype/contracts/pets";
import { PET_EGG_POOLS } from "@hype/contracts/pets/egg-pools";
import { petEggFunction, petEggImage } from "@hype/contracts/pets/eggs";
import { BulkJobModel, InventoryItemModel, mongoose } from "@hype/db";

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
const { grantItems } = await import("../inventory/testing");
const { workJob } = await import("./engine");
const { startEggsJob } = await import("./start");
const { listBulkDrops, stopBulkJob } = await import("./views");
const { runBulkJobs } = await import("./worker");

setDefaultTimeout(120_000);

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

type Player = Awaited<ReturnType<typeof player>>;

/** A player with `count` eggs of one kind. */
async function withEggs(count: number) {
	const owner = await player();
	const { _id: eggItem } = await makeItem({ type: PET_EGG_ITEM_TYPE });
	const eggs = await grantItems(owner, eggItem, count);
	return { eggItem, eggs, owner };
}

/** The same, and the job that hatches all of them. */
async function startHatching(count: number) {
	const { eggItem, owner } = await withEggs(count);
	const { job } = await startEggsJob(owner, {
		key: pressKey(),
		pick: { count },
	});
	return { eggItem, id: job.id, owner };
}

const petRows = ({ userId }: Player) =>
	InventoryItemModel.find({ pet: { $ne: null }, userId }).lean();

const wrap = (id: unknown, by: unknown) =>
	InventoryItemModel.updateOne(
		{ _id: id },
		{ $set: { wrap: { at: new Date(), by } } }
	);

const dropsOf = async (owner: Player, id: string, limit = 500) =>
	(await listBulkDrops(String(owner.userId), id, { limit, page: 1 })).items;

/** Every egg was used and gave one pet, and the result lists those pets. */
async function expectAllHatchedOnce(
	{ eggItem, id, owner }: Awaited<ReturnType<typeof startHatching>>,
	count: number
) {
	expect(await jobRow(id)).toMatchObject({
		done: count,
		failed: [],
		status: "done",
	});
	expect(await ownedOf(owner.userId, [eggItem])).toBe(0);
	const pets = await petRows(owner);
	expect(pets).toHaveLength(count);
	const drops = await dropsOf(owner, id);
	expect(drops.every((drop) => drop.count === 1)).toBe(true);
	expect(drops.map((drop) => drop.copyId ?? "").sort()).toEqual(
		pets.map((pet) => String(pet._id)).sort()
	);
}

describe("hatching many eggs", () => {
	test("a large batch goes on after its worker died", async () => {
		const hatching = await startHatching(120);
		await workOneGroup();
		expect((await jobRow(hatching.id)).done).toBe(10);
		// It dies in the middle of the job: the claim runs out.
		const dead = await mustClaim();
		await expireClaim(hatching.id);
		await runBulkJobs();
		await expectAllHatchedOnce(hatching, 120);
		// The first worker was only slow: it may not touch the job any more.
		await workJob(dead);
		await expectAllHatchedOnce(hatching, 120);
	});

	test("two workers on one job hatch no egg twice", async () => {
		const hatching = await startHatching(25);
		const slow = await mustClaim();
		await expireClaim(hatching.id);
		await Promise.all([workJob(slow), runBulkJobs()]);
		await expectAllHatchedOnce(hatching, 25);
	});

	test("every pet has its own genes, and the rarest comes first", async () => {
		const { id, owner } = await startHatching(60);
		await runBulkJobs();
		const drops = await dropsOf(owner, id);
		const ranks = ["Mythic", "Legendary", "Epic", "Rare", "Uncommon", "Common"];
		const order = drops.map(({ pet }) => ranks.indexOf(pet?.rarity ?? ""));
		expect(order).not.toContain(-1);
		expect(order).toEqual([...order].sort((a, b) => a - b));
		expect((await jobRow(id)).best?.pet?.rarity).toBe(
			drops[0]?.pet?.rarity as never
		);

		const rows = await petRows(owner);
		const genes = new Set(rows.map(({ pet }) => JSON.stringify(pet?.genes)));
		expect(genes.size).toBeGreaterThan(50);
	});

	test("Stop keeps the pets that hatched and the other eggs", async () => {
		const { eggItem, id, owner } = await startHatching(25);
		await workOneGroup();
		await stopBulkJob(String(owner.userId), id);
		await runBulkJobs();
		expect(await jobRow(id)).toMatchObject({ done: 10, status: "stopped" });
		expect(await ownedOf(owner.userId, [eggItem])).toBe(15);
		expect(await petRows(owner)).toHaveLength(10);
	});
});

test("a mixed batch: each egg gives a pet of its own pool (#2001)", async () => {
	const owner = await player();
	const kinds = ["common", "mythic"] as const;
	for (const key of kinds) {
		// biome-ignore lint/performance/noAwaitInLoops: one kind after the other
		const { _id } = await makeItem({
			function: petEggFunction(key),
			image: petEggImage(key),
			type: PET_EGG_ITEM_TYPE,
		});
		await grantItems(owner, _id, 6);
	}
	const { job } = await startEggsJob(owner, {
		key: pressKey(),
		pick: { count: 12 },
	});
	await runBulkJobs();
	const drops = await dropsOf(owner, job.id);
	expect(drops).toHaveLength(12);
	for (const key of kinds) {
		const mine = drops.filter((drop) => drop.eggImage === petEggImage(key));
		expect(mine).toHaveLength(6);
		const pool = new Set(PET_EGG_POOLS[key].species.map(({ id }) => id));
		expect(mine.every(({ pet }) => pool.has(pet?.species ?? 0))).toBe(true);
	}
});

describe("one press", () => {
	test("sent four times at once is one job and uses its eggs once", async () => {
		const { eggItem, owner } = await withEggs(8);
		const press = { key: pressKey(), pick: { count: 3 } };
		const starts = await Promise.all(
			[1, 2, 3, 4].map(() => startEggsJob(owner, press))
		);
		expect(new Set(starts.map(({ job }) => job.id)).size).toBe(1);
		const [opened, ...others] = starts.filter(({ started }) => started);
		expect(others).toEqual([]);
		expect(opened?.job).toMatchObject({ done: 3, reel: true, status: "done" });
		expect(opened?.results).toHaveLength(3);
		expect(await startEggsJob(owner, press)).toMatchObject({
			results: null,
			started: false,
		});
		expect(await ownedOf(owner.userId, [eggItem])).toBe(5);
		expect(await petRows(owner)).toHaveLength(3);
	});

	test("another press while one runs starts nothing", async () => {
		const { id, owner } = await startHatching(12);
		const other = await startEggsJob(owner, {
			key: pressKey(),
			pick: { count: 5 },
		});
		expect(other).toMatchObject({ results: null, started: false });
		expect(other.job.id).toBe(id);
		expect(await BulkJobModel.countDocuments({ kind: "eggs" })).toBe(1);
	});

	test("without an egg is refused", async () => {
		const { eggs, owner } = await withEggs(1);
		await wrap(eggs[0], owner.userId);
		await expect(
			startEggsJob(owner, { key: pressKey(), pick: { count: 1 } })
		).rejects.toMatchObject({ code: "NO_EGGS" });
	});
});

describe("wrapped and held eggs", () => {
	test("all eggs are the ones that are not wrapped", async () => {
		const { eggs, owner } = await withEggs(5);
		await wrap(eggs[0], owner.userId);
		const { job } = await startEggsJob(owner, {
			key: pressKey(),
			pick: { count: 5 },
		});
		expect(job).toMatchObject({ done: 4, failed: [], total: 4 });
		expect(await InventoryItemModel.exists({ _id: eggs[0] })).not.toBeNull();
	});

	test("a chosen one that is wrapped is skipped with the reason", async () => {
		const { eggItem, eggs, owner } = await withEggs(3);
		await wrap(eggs[1], owner.userId);
		const { job } = await startEggsJob(owner, {
			key: pressKey(),
			pick: { ids: eggs.map(String) },
		});
		expect(job).toMatchObject({ done: 2, status: "done", total: 3 });
		expect(job.failed).toMatchObject([{ code: "ITEM_WRAPPED", count: 1 }]);
		expect(await ownedOf(owner.userId, [eggItem])).toBe(1);
	});

	test("only the kind that was chosen, and the hold goes over", async () => {
		const { eggs, eggItem, owner } = await withEggs(2);
		const other = await makeItem({ type: PET_EGG_ITEM_TYPE });
		await grantItems(owner, other._id, 2);
		const heldUntil = new Date(Date.now() + 86_400_000);
		await InventoryItemModel.updateOne(
			{ _id: eggs[0] },
			{ $set: { heldUntil } }
		);
		await startEggsJob(owner, {
			key: pressKey(),
			pick: { count: 9, itemId: String(eggItem) },
		});
		expect(await ownedOf(owner.userId, [other._id])).toBe(2);
		const holds = (await petRows(owner)).map((pet) => pet.heldUntil ?? null);
		expect(holds).toHaveLength(2);
		expect(holds).toContainEqual(heldUntil);
		expect(holds).toContain(null);
	});
});
