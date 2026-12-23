// HTTP tests for the bulk jobs (#1721): one press is one job, a small opening
// answers with its chests, and a job belongs to the player who started it.
import { afterAll, describe, expect, test } from "bun:test";
import type {
	BulkDrop,
	BulkJob,
	BulkJobList,
	BulkJobView,
	ChestJobStart,
} from "@hype/contracts/bulk-jobs";
import {
	bulkDropsPageSchema,
	bulkJobViewSchema,
	chestJobStartSchema,
} from "@hype/contracts/bulk-jobs-schemas";
import type { PageResult } from "@hype/contracts/pagination";
import { BulkJobModel, mongoose } from "@hype/db";

import { clearTestDatabase } from "../testing/db";
import { type SessionUser, sessionUserFactory } from "../testing/session-users";
import { loadTestApp } from "../testing/test-app";

const { app, authEnv } = await loadTestApp();
const makeUser = sessionUserFactory(authEnv, {
	steamIdBase: 76_561_198_002_300_000n,
});
const { makeChest, makeEmptyChest, ownedOf, pressKey } = await import(
	"../testing/bulk-job-fixtures"
);
const { grantItems } = await import("../services/inventory/testing");
const { runBulkJobs } = await import("../services/bulk-jobs/worker");

const NO_JOB = String(new mongoose.Types.ObjectId());

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

const call = (
	method: "GET" | "POST",
	path: string,
	user: SessionUser,
	body?: unknown
) =>
	app.request(`/api${path}`, {
		body: body === undefined ? undefined : JSON.stringify(body),
		headers: {
			...(body === undefined ? {} : { "content-type": "application/json" }),
			cookie: user.cookie,
			origin: authEnv.origin,
		},
		method,
	});

async function read<T>(response: Response | Promise<Response>): Promise<T> {
	const res = await response;
	expect(res.status).toBe(200);
	return (await res.json()) as T;
}

const codeOf = async (res: Response) =>
	((await res.json()) as { error: { code: string } }).error.code;

/** A player with `count` chests of a new kind. */
async function withChests(count: number) {
	const user = await makeUser("user");
	const chest = await makeChest();
	const userId = new mongoose.Types.ObjectId(user.id);
	await grantItems({ steamId: user.steamId, userId }, chest._id, count);
	return { chestId: chest._id, user };
}

const open = (user: SessionUser, count: number, key: string = pressKey()) =>
	call("POST", "/inventory/chests/jobs", user, { key, pick: { count } });

describe("one press is one job", () => {
	test("a small opening answers its chests; the same key opens no more", async () => {
		const { chestId, user } = await withChests(5);
		const key = pressKey();
		const first = await read<ChestJobStart>(open(user, 3, key));
		expect(chestJobStartSchema.safeParse(first).success).toBe(true);
		expect(first.started).toBe(true);
		expect(first.results).toHaveLength(3);
		expect(first.job).toMatchObject({ done: 3, reel: true, status: "done" });

		const again = await read<ChestJobStart>(open(user, 3, key));
		expect(again).toMatchObject({ results: null, started: false });
		expect(again.job.id).toBe(first.job.id);
		expect(await ownedOf(user.id, [chestId])).toBe(2);
		expect(await BulkJobModel.countDocuments({ userId: user.id })).toBe(1);
	});

	test("the same key at the same moment, and another press while it runs", async () => {
		const { chestId, user } = await withChests(12);
		const key = pressKey();
		const starts = await Promise.all(
			[1, 2, 3].map(() => read<ChestJobStart>(open(user, 12, key)))
		);
		const [first] = starts;
		expect(starts.filter(({ started }) => started)).toHaveLength(1);
		expect(new Set(starts.map(({ job }) => job.id)).size).toBe(1);
		expect(first?.job).toMatchObject({ reel: false, status: "running" });

		const other = await read<ChestJobStart>(open(user, 5));
		expect(other).toMatchObject({ results: null, started: false });
		expect(other.job.id).toBe(String(first?.job.id));

		await runBulkJobs();
		expect(await ownedOf(user.id, [chestId])).toBe(0);
		expect(await BulkJobModel.countDocuments({ userId: user.id })).toBe(1);
	});

	test("no chests is an error; none opened is an empty list", async () => {
		const user = await makeUser("user");
		const none = await open(user, 1);
		expect(none.status).toBe(400);
		expect(await codeOf(none)).toBe("NO_CHESTS");

		// Nothing can drop from it: refused, and the page still gets an answer.
		const chest = await makeEmptyChest("Legendary");
		const userId = new mongoose.Types.ObjectId(user.id);
		await grantItems({ steamId: user.steamId, userId }, chest._id);
		const start = await read<ChestJobStart>(open(user, 1));
		expect(start.results).toEqual([]);
		expect(start.job.failed).toMatchObject([{ code: "CHEST_EMPTY", count: 1 }]);
	});

	test("a visitor and a bad body are refused", async () => {
		const { user } = await withChests(1);
		const visitor = await open({ ...user, cookie: "" }, 1);
		expect(visitor.status).toBe(401);
		expect((await open(user, 0)).status).toBe(400);
		expect((await open(user, 1, "short")).status).toBe(400);
	});
});

describe("looking at a job", () => {
	test("it is listed until seen, with what it gave", async () => {
		const { user } = await withChests(12);
		const { job } = await read<ChestJobStart>(open(user, 12));
		const listed = () => read<BulkJobList>(call("GET", "/bulk-jobs", user));
		expect((await listed()).jobs).toMatchObject([{ id: job.id, seen: false }]);

		// A running job has no result to look at yet.
		const path = `/bulk-jobs/${job.id}`;
		const early = await read<BulkJob>(call("POST", `${path}/seen`, user));
		expect(early.seen).toBe(false);

		await runBulkJobs();
		const view = await read<BulkJobView>(call("GET", path, user));
		expect(bulkJobViewSchema.safeParse(view).success).toBe(true);
		expect(view.job).toMatchObject({ done: 12, status: "done" });
		const drops = await read<PageResult<BulkDrop>>(
			call("GET", `${path}/drops`, user)
		);
		expect(bulkDropsPageSchema.safeParse(drops).success).toBe(true);
		const normal = drops.items.filter(({ bonus }) => !bonus);
		expect(normal.reduce((sum, { count }) => sum + count, 0)).toBe(12);
		// Best first: as rare as the job's best item (more than one may be).
		expect(drops.items[0]?.item.quality).toBe(
			String(view.job.best?.item.quality)
		);

		const seen = await read<BulkJob>(call("POST", `${path}/seen`, user));
		expect(seen.seen).toBe(true);
		expect((await listed()).jobs).toEqual([]);
	});

	test("Stop before the first group opens nothing", async () => {
		const { chestId, user } = await withChests(12);
		const { job } = await read<ChestJobStart>(open(user, 12));
		const path = `/bulk-jobs/${job.id}`;
		const stopping = await read<BulkJob>(call("POST", `${path}/stop`, user));
		expect(stopping).toMatchObject({ status: "running", stopping: true });
		await runBulkJobs();
		const { job: ended } = await read<BulkJobView>(call("GET", path, user));
		expect(ended).toMatchObject({ done: 0, status: "stopped", stopping: true });
		expect(await ownedOf(user.id, [chestId])).toBe(12);
	});

	test("another player's job does not exist", async () => {
		const { user } = await withChests(12);
		const { job } = await read<ChestJobStart>(open(user, 12));
		const stranger = await makeUser("user");
		const asked = [job.id, NO_JOB].flatMap((id) => [
			call("GET", `/bulk-jobs/${id}`, stranger),
			call("GET", `/bulk-jobs/${id}/drops`, stranger),
			call("POST", `/bulk-jobs/${id}/stop`, stranger),
			call("POST", `/bulk-jobs/${id}/seen`, stranger),
		]);
		for (const res of await Promise.all(asked)) {
			expect(res.status).toBe(404);
			// biome-ignore lint/performance/noAwaitInLoops: reads a finished answer
			expect(await codeOf(res)).toBe("BULK_JOB_NOT_FOUND");
		}
		const list = await read<BulkJobList>(call("GET", "/bulk-jobs", stranger));
		expect(list.jobs).toEqual([]);
		const { job: mine } = await read<BulkJobView>(
			call("GET", `/bulk-jobs/${job.id}`, user)
		);
		expect(mine.stopping).toBe(false);
	});
});
