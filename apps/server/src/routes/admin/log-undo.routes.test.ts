// Undo from the staff log over HTTP (#498): who may, what each kind of entry
// takes back, that it is logged, never works twice, and not after the same
// thing was changed again.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
	FEATURE_FLAG_KEYS,
	FEATURE_FLAGS,
} from "@hype/contracts/flag-registry";

import {
	act,
	makePost,
	makeReply,
	makeThread,
	patchThread,
	removeContent,
	restoreContent,
	threadOf,
} from "../../testing/staff-content-fixtures";
import {
	call,
	codeOf,
	db,
	getJson,
	logged,
	newId,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../testing/staff-content-harness";

const {
	FeatureFlagModel,
	IpBanModel,
	PostModel,
	ServerLogModel,
	TradeBanModel,
} = db;

let admin: TestUser;
let alice: TestUser;
let mod: TestUser;
let root: TestUser;

beforeAll(async () => {
	({ admin, alice, mod, root } = await setUpCast());
}, 60_000);

afterAll(tearDown, 60_000);

/** The newest entry for what an action changed. */
async function entryOf(target: string): Promise<string> {
	const log = await ServerLogModel.findOne({ target }).sort({ createdAt: -1 });
	if (!log) {
		throw new Error(`no log entry for ${target}`);
	}
	return String(log._id);
}

const undo = (user: TestUser | null, id: string, reason = "wrong player") =>
	call("POST", `/api/admin/logs/${id}/undo`, user, { reason });

async function refused(res: Response, status: number, code: string) {
	expect(`${res.status} ${await codeOf(res)}`).toBe(`${status} ${code}`);
}

interface Row {
	id: string;
	undo?: { by?: string; state: string };
}
const rowOf = async (user: TestUser, id: string) =>
	(
		await getJson<{ items: Row[] }>("/api/admin/logs?limit=100", user)
	).items.find((r) => r.id === id);

const stateOfPost = async (id: string) =>
	(await PostModel.findById(id).lean())?.deleted;

async function removedPost(by: TestUser) {
	const id = await makePost(alice);
	expect((await removeContent(by, "post", id)).status).toBe(200);
	return { entry: await entryOf(`post:${id}`), id };
}

describe("who may undo", () => {
	test("signed out 401, player and moderator 403, and nothing changes", async () => {
		const { entry, id } = await removedPost(mod);
		expect((await undo(null, entry)).status).toBe(401);
		expect((await undo(alice, entry)).status).toBe(403);
		expect((await undo(mod, entry)).status).toBe(403);
		expect((await undo(admin, entry, "x")).status).toBe(400);
		expect(await stateOfPost(id)).toBe(2);
	});

	test("an owner's action is undone by an owner only", async () => {
		const { entry, id } = await removedPost(root);
		expect((await rowOf(admin, entry))?.undo).toBeUndefined();
		expect((await rowOf(root, entry))?.undo).toEqual({ state: "ready" });
		await refused(await undo(admin, entry), 403, "FORBIDDEN");
		expect((await undo(root, entry)).status).toBe(200);
		expect(await stateOfPost(id)).toBe(0);
	});
});

describe("once, and only the latest", () => {
	test("a removed post comes back once, with the entry and reason logged", async () => {
		const { entry, id } = await removedPost(mod);
		expect((await rowOf(admin, entry))?.undo).toEqual({ state: "ready" });
		expect((await undo(admin, entry)).status).toBe(200);
		expect(await stateOfPost(id)).toBe(0);
		expect(
			await logged(
				admin,
				new RegExp(`restored .*${id}.*undo of log entry ${entry}: wrong player`)
			)
		).toBe(1);
		expect((await rowOf(admin, entry))?.undo).toMatchObject({
			state: "undone",
		});
		await refused(await undo(root, entry), 409, "ALREADY_UNDONE");
	});

	test("two at the same moment: one works", async () => {
		const { entry, id } = await removedPost(mod);
		const answers = await Promise.all([undo(admin, entry), undo(root, entry)]);
		expect(answers.map((r) => r.status).sort()).toEqual([200, 409]);
		expect(await stateOfPost(id)).toBe(0);
	});

	test("an older entry can't take back a newer removal", async () => {
		const { entry, id } = await removedPost(mod);
		expect((await restoreContent(mod, "post", id)).status).toBe(200);
		expect((await removeContent(mod, "post", id)).status).toBe(200);
		expect((await rowOf(admin, entry))?.undo).toBeUndefined();
		await refused(await undo(admin, entry), 409, "CHANGED_SINCE");
		expect(await stateOfPost(id)).toBe(2);
	});

	test("an entry without a way back, and one that does not exist", async () => {
		const plain = await ServerLogModel.create({ message: "kicked someone" });
		await refused(await undo(admin, String(plain._id)), 409, "NOT_UNDOABLE");
		await refused(await undo(admin, newId()), 404, "NOT_FOUND");
	});

	test("a refused way back leaves the entry open", async () => {
		const { entry, id } = await removedPost(mod);
		// Its author deleted it meanwhile: staff can't bring that back.
		await PostModel.updateOne({ _id: id }, { $set: { deleted: 1 } });
		await refused(await undo(admin, entry), 409, "REMOVED_BY_AUTHOR");
		const log = await ServerLogModel.findById(entry).lean();
		expect(log?.undoneAt ?? null).toBeNull();
	});
});

describe("what can be undone", () => {
	test("forum: a removed thread and reply, and a lock", async () => {
		const threadId = await makeThread(alice);
		const replyId = await makeReply(alice, threadId);
		expect((await act(mod, "replies", replyId, "remove")).status).toBe(200);
		expect((await threadOf(threadId))?.commentCount).toBe(0);
		expect((await undo(admin, await entryOf(`reply:${replyId}`))).status).toBe(
			200
		);
		expect((await threadOf(threadId))?.commentCount).toBe(1);

		const locked = await patchThread(mod, threadId, {
			locked: true,
			pinned: false,
		});
		expect(locked.status).toBe(200);
		expect(
			(await undo(admin, await entryOf(`thread:${threadId}`))).status
		).toBe(200);
		expect((await threadOf(threadId))?.locked).toBe(false);

		expect((await act(mod, "threads", threadId, "remove")).status).toBe(200);
		expect(
			(await undo(admin, await entryOf(`thread:${threadId}`))).status
		).toBe(200);
		expect((await threadOf(threadId))?.deleted).toBe(0);
	});

	test("a trade ban and an address-only IP ban are lifted", async () => {
		const given = await call(
			"POST",
			`/api/admin/users/${alice.id}/trade-bans`,
			mod,
			{ days: 7, reason: "Took items and never paid" }
		);
		expect(given.status).toBe(200);
		const tradeBan = ((await given.json()) as { id: string }).id;
		expect(
			(await undo(admin, await entryOf(`trade-ban:${tradeBan}`))).status
		).toBe(200);
		expect(
			(await TradeBanModel.findById(tradeBan).lean())?.liftedAt
		).toBeTruthy();

		const set = await call("POST", "/api/admin/ip-bans", admin, {
			expiresInDays: 30,
			ip: "192.0.2.77",
			reason: "Came back on a new account",
		});
		expect(set.status).toBe(200);
		const ipBan = ((await set.json()) as { id: string }).id;
		expect((await undo(admin, await entryOf(`ip-ban:${ipBan}`))).status).toBe(
			200
		);
		expect((await IpBanModel.findById(ipBan).lean())?.revokedAt).toBeTruthy();
	});

	test("a feature flag goes back, and that undo can be undone", async () => {
		const [key] = FEATURE_FLAG_KEYS;
		if (!key) {
			throw new Error("no feature flags");
		}
		const start = FEATURE_FLAGS[key].default;
		const stored = async () =>
			(await FeatureFlagModel.findOne({ key }).lean())?.enabled;
		const put = await call("PUT", `/api/admin/flags/${key}`, admin, {
			enabled: !start,
		});
		expect(put.status).toBe(200);
		expect((await undo(admin, await entryOf(`flag:${key}`))).status).toBe(200);
		expect(await stored()).toBe(start);
		expect((await undo(admin, await entryOf(`flag:${key}`))).status).toBe(200);
		expect(await stored()).toBe(!start);
		expect((await undo(admin, await entryOf(`flag:${key}`))).status).toBe(200);
	});
});
