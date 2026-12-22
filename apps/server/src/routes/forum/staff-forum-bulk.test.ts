// Staff bulk actions on the forum (#1214) over HTTP, POST
// /api/forum/staff/bulk: only staff may call it, each thread or reply is
// checked and logged on its own, rows that cannot change are skipped with a
// reason, and "select all matching" acts on the list filter.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type { ForumBulkResult } from "@hype/contracts/forum-bulk";

import {
	act,
	FORUM_STAFF,
	makeReply,
	makeThread,
	threadOf,
} from "../../testing/staff-content-fixtures";
import {
	call,
	codeOf,
	db,
	logged,
	newId,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../testing/staff-content-harness";

const { ForumCategoryModel, ForumCommentModel, RateLimitModel } = db;

const BULK = `${FORUM_STAFF}/bulk`;
const REASON = "bulk clean-up";
const REASON_RE = /bulk clean-up/;

let alice: TestUser;
let bob: TestUser;
let mod: TestUser;
let mod2: TestUser;
let help: string;
let trading: string;

beforeAll(async () => {
	({ alice, bob, mod, mod2 } = await setUpCast());
	const cats = await ForumCategoryModel.insertMany([
		{ color: "ff0000", name: "Help", priority: 0 },
		{ color: "00ff00", name: "Trading", priority: 1 },
	]);
	[help, trading] = cats.map((c) => String(c._id)) as [string, string];
}, 60_000);

// The route takes 20 bulk actions a minute per staff account.
beforeEach(async () => {
	await RateLimitModel.deleteMany({});
});

afterAll(tearDown, 60_000);

const bulk = (user: TestUser | null, body: Record<string, unknown>) =>
	call("POST", BULK, user, body);

async function bulkOk(user: TestUser, body: Record<string, unknown>) {
	const res = await bulk(user, body);
	expect(res.status).toBe(200);
	return (await res.json()) as ForumBulkResult;
}

const threads = (action: string, ids: string[], extra = {}) => ({
	action,
	ids,
	kind: "threads",
	...extra,
});

describe("who may call it", () => {
	test("signed out 401, a player 403, and nothing changes", async () => {
		const id = await makeThread(alice);
		expect((await bulk(null, threads("lock", [id]))).status).toBe(401);
		expect((await bulk(bob, threads("lock", [id]))).status).toBe(403);
		expect((await threadOf(id))?.locked).toBeFalsy();
	});

	test("the body needs ids or a filter, not both", async () => {
		const id = await makeThread(alice);
		const neither = { action: "lock", kind: "threads" };
		expect((await bulk(mod, neither)).status).toBe(400);
		const both = threads("lock", [id], { filter: { state: "all" } });
		expect((await bulk(mod, both)).status).toBe(400);
	});

	test("remove needs a reason", async () => {
		const id = await makeThread(alice);
		expect((await bulk(mod, threads("remove", [id]))).status).toBe(400);
		expect((await threadOf(id))?.deleted ?? 0).toBe(0);
	});
});

describe("threads", () => {
	test("pin, lock and archive change every thread, and back", async () => {
		const first = await makeThread(alice);
		const ids = [first, await makeThread(bob)];
		for (const [on, off, read] of [
			["pin", "unpin", "pinned"],
			["lock", "unlock", "locked"],
			["archive", "unarchive", "archivedAt"],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one action after another on the same threads
			expect(await bulkOk(mod, threads(on, ids))).toEqual({
				changed: ids,
				skipped: [],
			});
			for (const id of ids) {
				// biome-ignore lint/performance/noAwaitInLoops: small check per thread
				expect((await threadOf(id))?.[read]).toBeTruthy();
			}
			// Again: nothing to do, and it says why.
			const again = await bulkOk(mod, threads(on, ids));
			expect(again.changed).toEqual([]);
			expect(again.skipped).toHaveLength(2);
			expect((await bulkOk(mod, threads(off, ids))).changed).toEqual(ids);
			expect((await threadOf(first))?.[read]).toBeFalsy();
		}
	});

	test("move puts them in one category", async () => {
		const a = await makeThread(alice, { tagIds: [help] });
		const b = await makeThread(alice, { tagIds: [trading] });
		const result = await bulkOk(
			mod,
			threads("move", [a, b], { categoryId: trading })
		);
		expect(result.changed).toEqual([a]);
		expect(result.skipped).toEqual([{ id: b, why: "already in Trading" }]);
		expect((await threadOf(a))?.tagIds?.map(String)).toEqual([trading]);
	});

	test("remove skips staff of the same role and unknown ids, and logs each one", async () => {
		const mine = await makeThread(alice, { title: "bulk remove one" });
		const other = await makeThread(bob, { title: "bulk remove two" });
		const staff = await makeThread(mod2);
		const gone = newId();
		const result = await bulkOk(
			mod,
			threads("remove", [mine, other, staff, gone], { reason: REASON })
		);
		expect(result.changed).toEqual([mine, other]);
		expect(result.skipped.map((s) => s.id)).toEqual([staff, gone]);
		expect(result.skipped[1]?.why).toBe("not found");
		expect((await threadOf(staff))?.deleted ?? 0).toBe(0);
		expect(await logged(mod, REASON_RE)).toBe(2);

		const back = await bulkOk(
			mod,
			threads("restore", [mine, other], { reason: "mistake" })
		);
		expect(back.changed).toEqual([mine, other]);
		expect((await threadOf(mine))?.deleted ?? 0).toBe(0);
	});

	test("select all matching acts on the filter only", async () => {
		const hit = await makeThread(bob, { title: "zebra auction" });
		const miss = await makeThread(alice, { title: "zebra auction" });
		const result = await bulkOk(mod, {
			action: "lock",
			filter: { author: bob.steamId, q: "zebra auction", state: "all" },
			kind: "threads",
		});
		expect(result.changed).toEqual([hit]);
		expect((await threadOf(miss))?.locked).toBeFalsy();
		const none = await bulk(mod, {
			action: "lock",
			filter: { q: "nothing has this title", state: "all" },
			kind: "threads",
		});
		expect(none.status).toBe(400);
		expect(await codeOf(none)).toBe("BULK_SIZE");
	});
});

describe("replies", () => {
	test("remove and restore, leaving what is already removed", async () => {
		const thread = await makeThread(alice);
		const one = await makeReply(bob, thread);
		const two = await makeReply(alice, thread);
		expect((await act(mod, "replies", two, "remove")).status).toBe(200);
		const body = { ids: [one, two], kind: "replies", reason: "off topic" };
		const removed = await bulkOk(mod, { ...body, action: "remove" });
		expect(removed.changed).toEqual([one]);
		expect(removed.skipped).toEqual([{ id: two, why: "already removed" }]);
		expect((await ForumCommentModel.findById(one).lean())?.deleted).toBe(2);
		const back = await bulkOk(mod, { ...body, action: "restore" });
		expect(back.changed).toEqual([one, two]);
	});

	test("replies take no thread action", async () => {
		const thread = await makeThread(alice);
		const id = await makeReply(bob, thread);
		const res = await bulk(mod, { action: "lock", ids: [id], kind: "replies" });
		expect(res.status).toBe(400);
	});
});
