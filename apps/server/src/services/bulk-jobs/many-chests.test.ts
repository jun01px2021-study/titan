// Thousands of chests in one press (#1721), on a real database. The reported
// opening of 7,000 stopped after 2,400; this one goes past that, with what
// can happen on the way: the server restarts, a worker dies, two servers work
// on it at once. Every chest is used once and gave one drop, the player has
// all of them, and the result lists all of them.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { setTimeout as sleep } from "node:timers/promises";
import {
	BULK_DROPS_PAGE,
	type BulkDrop,
	bulkLeftCount,
} from "@hype/contracts/bulk-jobs";
import { mongoose } from "@hype/db";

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
	dropsOf,
	expireClaim,
	jobRow,
	makeChest,
	makeItem,
	mustClaim,
	ownedOf,
	pressKey,
} = await import("../../testing/bulk-job-fixtures");
const { grantItems } = await import("../inventory/testing");
const { workJob } = await import("./engine");
const { startChestJob } = await import("./start");
const { listBulkDrops, listBulkJobs, seeBulkJob } = await import("./views");
const { runBulkJobs } = await import("./worker");

/** Past the 2,400 where the reported opening stopped. */
const CHESTS = 3000;
/** Different items to get: more than one page of the result. */
const ITEMS = 90;
/** Groups before the server restarts. */
const FIRST_GROUPS = 30;

setDefaultTimeout(280_000);

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

/** Every page of the result, as the window loads them. */
async function allPages(userId: string, id: string): Promise<BulkDrop[]> {
	const drops: BulkDrop[] = [];
	let page = 1;
	let pages = 1;
	while (page <= pages) {
		// biome-ignore lint/performance/noAwaitInLoops: page after page, as the window does
		const answer = await listBulkDrops(userId, id, {
			limit: BULK_DROPS_PAGE,
			page,
		});
		drops.push(...answer.items);
		({ pages } = answer);
		page += 1;
	}
	return drops;
}

test(`${CHESTS} chests in one press: each used once, every drop listed`, async () => {
	const owner = await player();
	const userId = String(owner.userId);
	const chest = await makeChest();
	for (let item = 0; item < ITEMS; item += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: a few items for the chest to give
		await makeItem({ price: 500, quality: "Rare" });
	}
	for (let given = 0; given < CHESTS; given += 1000) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction for each thousand
		await grantItems(owner, chest._id, 1000);
	}
	const press = { key: pressKey(), pick: { count: CHESTS } };
	const { job, started } = await startChestJob(owner, press);
	expect([started, job.total]).toEqual([true, CHESTS]);

	// The server restarts: the job is let go after the group it is on.
	const restart = new AbortController();
	let groups = 0;
	await workJob(await mustClaim(), {
		onResults: () => {
			groups += 1;
			if (groups === FIRST_GROUPS) {
				restart.abort();
			}
		},
		signal: restart.signal,
	});
	const early = await jobRow(job.id);
	expect(early).toMatchObject({ done: groups * 10, status: "running" });
	expect(await ownedOf(userId, [chest._id])).toBe(CHESTS - early.done);

	// The page asks again after its answer got lost: the same job.
	const again = await startChestJob(owner, press);
	expect([again.started, again.job.id]).toEqual([false, job.id]);

	// A worker that held the job too long and another server, side by side.
	const slow = await mustClaim();
	await expireClaim(job.id);
	await Promise.all([workJob(slow), runBulkJobs(), runBulkJobs()]);
	let row = await jobRow(job.id);
	while (row.status === "running") {
		// biome-ignore lint/performance/noAwaitInLoops: the next run, as the queue starts it
		await runBulkJobs();
		await sleep(100);
		row = await jobRow(job.id);
	}
	expect(row).toMatchObject({ done: CHESTS, failed: [], status: "done" });
	expect(bulkLeftCount(row)).toBe(0);
	// Chests used = drops given, and the player has them.
	expect(await ownedOf(userId, [chest._id])).toBe(0);
	const given = await dropsOf(job.id);
	expect(given.normal).toBe(CHESTS);
	expect(await ownedOf(userId, given.itemIds)).toBe(given.copies);

	// The result waits until it is looked at, and lists all of them.
	expect((await listBulkJobs(userId)).jobs.map(({ id }) => id)).toEqual([
		job.id,
	]);
	const listed = await allPages(userId, job.id);
	expect(listed.length).toBeGreaterThan(BULK_DROPS_PAGE);
	expect(new Set(listed.map(({ key }) => key)).size).toBe(listed.length);
	expect(listed.reduce((sum, { count }) => sum + count, 0)).toBe(given.copies);
	await seeBulkJob(userId, job.id);
	expect((await listBulkJobs(userId)).jobs).toEqual([]);
});
