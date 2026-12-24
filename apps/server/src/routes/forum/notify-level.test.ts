// How loud the forum is for one player, over HTTP (#1232): a thread's level
// (watching, normal, muted) and watching a category.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type {
	CreateThreadResponse,
	ForumNotifyLevel,
	ThreadDetail,
	WatchedCategories,
} from "@hype/contracts/forum";

import { makeThread } from "../../testing/staff-content-fixtures";
import {
	call,
	codeOf,
	db,
	getJson,
	makeUser,
	newId,
	oid,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../testing/staff-content-harness";

const {
	BlockModel,
	ForumCategoryModel,
	ForumCategoryWatchModel,
	NotificationModel,
} = db;

let admin: TestUser;
let alice: TestUser;
let bob: TestUser;

beforeAll(async () => {
	({ admin } = await setUpCast());
}, 60_000);

// New ones for each test: replies are rate limited per player.
beforeEach(async () => {
	[alice, bob] = await Promise.all([makeUser(), makeUser()]);
});

afterAll(tearDown, 60_000);

const setLevel = (user: TestUser | null, id: string, level: string) =>
	call("PUT", `/api/forum/threads/${id}/notify-level`, user, { level });

const setSubscribed = (user: TestUser, id: string, subscribed: boolean) =>
	call("PUT", `/api/forum/threads/${id}/subscription`, user, { subscribed });

const levelOf = async (user: TestUser, id: string) => {
	const { viewer } = await getJson<ThreadDetail>(
		`/api/forum/threads/${id}`,
		user
	);
	// The old on/off always agrees with the level.
	expect(viewer.subscribed).toBe(viewer.notifyLevel === "watching");
	return viewer.notifyLevel;
};

/** Reply over HTTP; returns the reply's id. */
async function reply(
	user: TestUser,
	id: string,
	content: string,
	replyTo?: string
) {
	const res = await call("POST", `/api/forum/threads/${id}/comments`, user, {
		content,
		replyTo,
	});
	expect(res.status).toBe(201);
	const { comment } = (await res.json()) as { comment: { id: string } };
	return comment.id;
}

/** What `user` was told about thread `id`, oldest first. */
const told = async (user: TestUser, id: string) =>
	(
		await NotificationModel.find({
			"payload.threadId": id,
			recipientId: oid(user.id),
		})
			.sort({ _id: 1 })
			.lean()
	).map((n) => n.type);

const mention = (user: TestUser) => `@${user.steamId} look`;

describe("a thread's level", () => {
	test("is normal until it is set, and shows as set", async () => {
		const id = await makeThread(alice);
		expect(await levelOf(bob, id)).toBe("normal");
		const levels: ForumNotifyLevel[] = ["watching", "muted", "normal"];
		for (const level of levels) {
			// biome-ignore lint/performance/noAwaitInLoops: one level after the other
			const res = await setLevel(bob, id, level);
			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({
				level,
				subscribed: level === "watching",
			});
			expect(await levelOf(bob, id)).toBe(level);
		}
		// Bob's alone.
		expect(await levelOf(alice, id)).toBe("normal");
	});

	test("needs a signed-in player, a real thread and a known level", async () => {
		const id = await makeThread(alice);
		expect((await setLevel(null, id, "muted")).status).toBe(401);
		expect((await setLevel(bob, id, "loud")).status).toBe(400);
		const missing = await setLevel(bob, newId(), "muted");
		expect(missing.status).toBe(404);
		expect(await codeOf(missing)).toBe("THREAD_NOT_FOUND");
		const signedOut = await getJson<ThreadDetail>(
			`/api/forum/threads/${id}`,
			null
		);
		expect(signedOut.viewer.notifyLevel).toBeUndefined();
	});

	test("watching hears every reply, normal only what is for them", async () => {
		const id = await makeThread(alice);
		const mine = await reply(bob, id, "first");
		await setLevel(bob, id, "watching");
		await reply(alice, id, "to everyone");
		expect(await told(bob, id)).toEqual(["forum.comment"]);

		await setLevel(bob, id, "normal");
		await reply(alice, id, "to everyone again");
		await reply(alice, id, "to bob", mine);
		expect(await told(bob, id)).toEqual(["forum.comment", "forum.reply"]);
	});

	test("muted hears nothing, not even a reply to them or a mention", async () => {
		const id = await makeThread(alice);
		const mine = await reply(bob, id, "first");
		await setLevel(bob, id, "muted");
		await reply(alice, id, "to bob", mine);
		await reply(alice, id, mention(bob));
		const like = await call("PUT", `/api/forum/comments/${mine}/like`, alice, {
			liked: true,
		});
		expect(like.status).toBe(200);
		expect(await told(bob, id)).toEqual([]);

		await setLevel(bob, id, "watching");
		await reply(alice, id, "to everyone");
		expect(await told(bob, id)).toEqual(["forum.comment"]);
	});

	test("replying watches a thread, unless they picked a level", async () => {
		const first = await makeThread(alice);
		await reply(bob, first, "hello");
		expect(await levelOf(bob, first)).toBe("watching");

		const picked = await makeThread(alice);
		await setLevel(bob, picked, "muted");
		await reply(bob, picked, "hello");
		expect(await levelOf(bob, picked)).toBe("muted");
		await setLevel(bob, picked, "normal");
		await reply(bob, picked, "hello again");
		expect(await levelOf(bob, picked)).toBe("normal");
	});

	test("the old on/off switch never unmutes by turning off", async () => {
		const id = await makeThread(alice);
		await setLevel(bob, id, "muted");
		expect(await (await setSubscribed(bob, id, false)).json()).toEqual({
			subscribed: false,
		});
		expect(await levelOf(bob, id)).toBe("muted");
		await setSubscribed(bob, id, true);
		expect(await levelOf(bob, id)).toBe("watching");
		await setSubscribed(bob, id, false);
		expect(await levelOf(bob, id)).toBe("normal");
	});
});

describe("watching a category", () => {
	const makeCategory = async (name: string) =>
		String((await ForumCategoryModel.create({ name }))._id);

	const watch = (user: TestUser | null, id: string, watching: boolean) =>
		call("PUT", `/api/forum/categories/${id}/watch`, user, { watching });

	const watched = async (user: TestUser) =>
		(await getJson<WatchedCategories>("/api/forum/categories/watching", user))
			.ids;

	/** A new thread over HTTP, as the player posts it. */
	async function post(user: TestUser, tagIds: string[], message = "hello") {
		const res = await call("POST", "/api/forum/threads", user, {
			message,
			tagIds,
			title: "A new guide",
		});
		expect(res.status).toBe(201);
		return ((await res.json()) as CreateThreadResponse).id;
	}

	test("is saved per player, on and off, any number of times", async () => {
		const guides = await makeCategory("Guides one");
		expect((await watch(bob, guides, true)).status).toBe(200);
		const again = await watch(bob, guides, true);
		expect(await again.json()).toEqual({ watching: true });
		expect(await watched(bob)).toEqual([guides]);
		expect(await watched(alice)).toEqual([]);
		expect((await watch(bob, guides, false)).status).toBe(200);
		expect(await watched(bob)).toEqual([]);
	});

	test("needs a signed-in player and a real category", async () => {
		const guides = await makeCategory("Guides two");
		expect((await watch(null, guides, true)).status).toBe(401);
		expect(
			(await call("GET", "/api/forum/categories/watching", null)).status
		).toBe(401);
		const missing = await watch(bob, newId(), true);
		expect(missing.status).toBe(404);
		expect(await codeOf(missing)).toBe("CATEGORY_NOT_FOUND");
	});

	test("tells of each new thread once, not its author or who blocked them", async () => {
		const [guides, maps] = await Promise.all([
			makeCategory("Guides three"),
			makeCategory("Maps three"),
		]);
		const [author, blocker] = await Promise.all([makeUser(), makeUser()]);
		await Promise.all([
			watch(bob, guides, true),
			watch(bob, maps, true),
			watch(author, guides, true),
			watch(blocker, guides, true),
			BlockModel.create({
				blockedId: oid(author.id),
				blockerId: oid(blocker.id),
			}),
		]);
		const id = await post(author, [guides, maps]);
		expect(await told(bob, id)).toEqual(["forum.category.thread"]);
		expect(await told(author, id)).toEqual([]);
		expect(await told(blocker, id)).toEqual([]);

		// A mention says it already.
		const mentioning = await post(author, [guides], mention(bob));
		expect(await told(bob, mentioning)).toEqual(["forum.mention"]);

		await Promise.all([watch(bob, guides, false), watch(bob, maps, false)]);
		expect(await told(bob, await post(author, [guides]))).toEqual([]);
	});

	test("ends with the category", async () => {
		const gone = await makeCategory("Guides four");
		await watch(bob, gone, true);
		const res = await call("DELETE", `/api/forum/categories/${gone}`, admin);
		expect(res.status).toBe(200);
		expect(
			await ForumCategoryWatchModel.countDocuments({ categoryId: oid(gone) })
		).toBe(0);
	});
});
