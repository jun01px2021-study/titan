// New replies since the last visit, over HTTP (#1231): the count on thread
// cards and the first new reply on the thread, and what is not counted.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { randomUUID } from "node:crypto";
import type { ThreadDetail, ThreadFeedPage } from "@hype/contracts/forum";

import { makeThread } from "../../testing/staff-content-fixtures";
import {
	app,
	call,
	db,
	getJson,
	makeUser,
	oid,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../testing/staff-content-harness";

// After the harness, which sets the test environment.
const { ENV } = await import("../../env.server");

const { BlockModel, ForumReadModel } = db;

let author: TestUser;
let other: TestUser;
let reader: TestUser;

beforeAll(async () => {
	await setUpCast();
}, 60_000);

// New ones for each test: replies are rate limited per player.
beforeEach(async () => {
	[author, other, reader] = await Promise.all([
		makeUser(),
		makeUser(),
		makeUser(),
	]);
});

afterAll(tearDown, 60_000);

// A request without a browser's name counts as a bot, and bots read nothing.
const BROWSER =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36";

/** The thread page loads in a browser. */
async function open(user: TestUser, id: string) {
	const res = await app.request(`/api/forum/threads/${id}/view`, {
		headers: {
			cookie: user.cookie,
			"idempotency-key": randomUUID(),
			origin: new URL(ENV.BETTER_AUTH_URL).origin,
			"user-agent": BROWSER,
		},
		method: "POST",
	});
	expect(res.status).toBe(200);
}

async function reply(user: TestUser, id: string, replyTo?: string) {
	const res = await call("POST", `/api/forum/threads/${id}/comments`, user, {
		content: "a reply",
		replyTo,
	});
	expect(res.status).toBe(201);
	const { comment } = (await res.json()) as { comment: { id: string } };
	return comment.id;
}

const onCard = async (user: TestUser | null, id: string) => {
	const { items } = await getJson<ThreadFeedPage>(
		"/api/forum/threads?feed=new",
		user
	);
	const card = items.find((t) => t.id === id);
	expect(card).toBeDefined();
	return card?.newReplies;
};

const inThread = async (user: TestUser | null, id: string) =>
	(await getJson<ThreadDetail>(`/api/forum/threads/${id}`, user)).viewer.unread;

describe("new replies", () => {
	test("count from the last visit, and the next visit ends them", async () => {
		const id = await makeThread(author);
		await reply(author, id);
		// Never opened: the thread is new as a whole.
		expect(await onCard(reader, id)).toBeUndefined();
		expect(await inThread(reader, id)).toBeNull();

		await open(reader, id);
		expect(await onCard(reader, id)).toBeUndefined();
		const first = await reply(author, id);
		await reply(other, id, first);
		expect(await onCard(reader, id)).toBe(2);
		expect(await inThread(reader, id)).toEqual({ count: 2, firstId: first });

		await open(reader, id);
		expect(await onCard(reader, id)).toBeUndefined();
		expect(await inThread(reader, id)).toBeNull();
		expect(await ForumReadModel.countDocuments({ threadId: oid(id) })).toBe(1);
	});

	test("are each player's own; signed out there are none", async () => {
		const id = await makeThread(author);
		await open(reader, id);
		await reply(author, id);
		expect(await onCard(reader, id)).toBe(1);
		expect(await onCard(other, id)).toBeUndefined();
		expect(await onCard(null, id)).toBeUndefined();
		expect(await inThread(null, id)).toBeUndefined();
	});

	test("leave out what the player wrote or does not see", async () => {
		const id = await makeThread(author);
		await open(reader, id);
		await reply(reader, id);
		expect(await onCard(reader, id)).toBeUndefined();

		// Under a comment that is deleted afterwards.
		const parent = await reply(author, id);
		await reply(other, id, parent);
		expect(await onCard(reader, id)).toBe(2);
		await call("DELETE", `/api/forum/comments/${parent}`, author);
		expect(await onCard(reader, id)).toBeUndefined();
		expect(await inThread(reader, id)).toBeNull();

		// By a player they blocked.
		await reply(other, id);
		expect(await onCard(reader, id)).toBe(1);
		await BlockModel.create({
			blockedId: oid(other.id),
			blockerId: oid(reader.id),
		});
		expect(await onCard(reader, id)).toBeUndefined();
	});
});
