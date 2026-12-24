// Awards on activity posts (#172) over HTTP: the price is charged once, only
// for someone else's post that is still there, never across a block; everyone
// sees the counts, and the author is told.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import type { AwardCount } from "@hype/contracts/awards";
import type { AwardsResponse } from "@hype/contracts/post-extras";

import {
	makePost,
	makeWallComment,
	removeContent,
} from "../../testing/staff-content-fixtures";
import {
	app,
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

const { ENV } = await import("../../env.server");
const {
	BanModel,
	BlockModel,
	ContentAwardModel,
	LedgerEntryModel,
	NotificationModel,
	PostModel,
	ProfileModel,
} = db;

let author: TestUser;
let mod: TestUser;
let reader: TestUser;

beforeAll(async () => {
	({ alice: author, bob: reader, mod } = await setUpCast());
}, 60_000);

afterAll(tearDown, 60_000);

interface Post {
	awards: AwardCount[];
	canAward: boolean;
	id: string;
}

interface Givers {
	items: { award: string; id: string; player: { steamId: string } }[];
	nextCursor: string | null;
}

const url = (id: string) => `/api/social/posts/${id}/awards`;

const give = (
	user: TestUser | null,
	id: string,
	award = "helpful",
	gems = 100
) => call("POST", url(id), user, { award, gems });

const setGems = (user: TestUser, gems: number) =>
	ProfileModel.updateOne({ userId: user.id }, { $set: { gems } });

const gemsOf = async (user: TestUser) =>
	(await ProfileModel.findOne({ userId: user.id }).lean())?.gems;

const read = async (id: string, user: TestUser | null) =>
	(await getJson<{ post: Post }>(`/api/social/posts/${id}`, user)).post;

const charges = (id: string) =>
	LedgerEntryModel.countDocuments({ reason: "social.award", refId: id });

const notes = (id: string) =>
	NotificationModel.find({
		"payload.postId": id,
		type: "social.award",
	}).lean();

/** A new player each time: one may give only ten awards a minute. */
async function giver(gems = 1000) {
	const user = await makeUser();
	await setGems(user, gems);
	return user;
}

/** Refused with this status and code, and nothing was paid or stored. */
async function refused(
	res: Response,
	id: string,
	status: number,
	code: string
) {
	expect(res.status).toBe(status);
	expect(await codeOf(res)).toBe(code);
	expect(await charges(id)).toBe(0);
	expect(await ContentAwardModel.countDocuments({ targetId: id })).toBe(0);
}

describe("giving an award", () => {
	test("costs its price once; the gems do not go to the author", async () => {
		const id = await makePost(author);
		const user = await giver();
		const before = await gemsOf(author);
		expect(await read(id, user)).toMatchObject({ awards: [], canAward: true });

		const res = await give(user, id);
		expect(res.status).toBe(200);
		expect(((await res.json()) as AwardsResponse).awards).toEqual([
			{ award: "helpful", count: 1 },
		]);
		expect(await gemsOf(user)).toBe(900);
		expect(await gemsOf(author)).toBe(before as number);
		expect(
			await LedgerEntryModel.findOne({
				reason: "social.award",
				refId: id,
			}).lean()
		).toMatchObject({ currency: "gems", delta: -100, refType: "Post" });
	});

	test("a retry with the same key is charged once", async () => {
		const id = await makePost(author);
		const user = await giver();
		const key = randomUUID();
		const send = () =>
			app.request(url(id), {
				body: JSON.stringify({ award: "helpful", gems: 100 }),
				headers: {
					"content-type": "application/json",
					cookie: user.cookie,
					"idempotency-key": key,
					origin: new URL(ENV.BETTER_AUTH_URL).origin,
				},
				method: "POST",
			});
		expect((await send()).status).toBe(200);
		expect((await send()).status).toBe(200);
		expect(await gemsOf(user)).toBe(900);
		expect(await charges(id)).toBe(1);
		expect(await ContentAwardModel.countDocuments({ targetId: id })).toBe(1);
	});

	test("one player gives several, and so do several players", async () => {
		const id = await makePost(author);
		const [one, two] = [await giver(), await giver()];
		await give(one, id, "funny", 250);
		await give(one, id, "nice", 50);
		await give(one, id, "nice", 50);
		await give(two, id, "nice", 50);
		expect(await gemsOf(one)).toBe(650);
		expect((await read(id, null)).awards).toEqual([
			{ award: "nice", count: 3 },
			{ award: "funny", count: 1 },
		]);
	});

	test("nothing happens without enough gems", async () => {
		const id = await makePost(author);
		const user = await giver(99);
		await refused(await give(user, id), id, 400, "INSUFFICIENT_FUNDS");
		expect(await gemsOf(user)).toBe(99);
		expect(await notes(id)).toEqual([]);
	});

	test("nor for another price, or an award that does not exist", async () => {
		const id = await makePost(author);
		const user = await giver();
		await refused(
			await give(user, id, "helpful", 50),
			id,
			409,
			"PRICE_CHANGED"
		);
		expect((await give(user, id, "golden", 100)).status).toBe(400);
		expect(await gemsOf(user)).toBe(1000);
	});
});

describe("who can't", () => {
	test("the author, for their own post", async () => {
		const own = await giver();
		const id = await makePost(own);
		expect((await read(id, own)).canAward).toBe(false);
		await refused(await give(own, id), id, 403, "FORBIDDEN");
		expect(await gemsOf(own)).toBe(1000);
	});

	test("nobody, for a removed or unknown post", async () => {
		const id = await makePost(author);
		const user = await giver();
		expect((await removeContent(mod, "post", id)).status).toBe(200);
		await refused(await give(user, id), id, 404, "NOT_FOUND");
		const unknown = newId();
		await refused(await give(user, unknown), unknown, 404, "NOT_FOUND");
		expect(await gemsOf(user)).toBe(1000);
	});

	test("nobody outside the guild, for a members-only post", async () => {
		const id = await makePost(author);
		await PostModel.updateOne(
			{ _id: id },
			{ $set: { guildId: oid(newId()), guildOnly: true } }
		);
		await refused(await give(await giver(), id), id, 404, "NOT_FOUND");
	});

	test("nobody, for a post the site wrote", async () => {
		const id = await makePost(author);
		await PostModel.updateOne(
			{ _id: id },
			{ $set: { kind: "level_up", payload: { level: 50 } } }
		);
		expect((await read(id, reader)).canAward).toBe(false);
		await refused(await give(await giver(), id), id, 403, "FORBIDDEN");
	});

	test("neither side of a block", async () => {
		const id = await makePost(author);
		const [blocker, blocked] = [await giver(), await giver()];
		await BlockModel.create([
			{ blockedId: oid(author.id), blockerId: oid(blocker.id) },
			{ blockedId: oid(blocked.id), blockerId: oid(author.id) },
		]);
		await refused(await give(blocker, id), id, 403, "BLOCKED");
		await refused(await give(blocked, id), id, 403, "BLOCKED");
		expect([await gemsOf(blocker), await gemsOf(blocked)]).toEqual([
			1000, 1000,
		]);
	});

	test("a banned player", async () => {
		const id = await makePost(author);
		const banned = await giver();
		await BanModel.create({
			permanent: true,
			reason: "Aimbot",
			steamId: banned.steamId,
		});
		await refused(await give(banned, id), id, 403, "BANNED");
		expect(await gemsOf(banned)).toBe(1000);
	});

	test("a signed-out visitor", async () => {
		const id = await makePost(author);
		expect((await read(id, null)).canAward).toBe(false);
		await refused(await give(null, id), id, 401, "UNAUTHORIZED");
	});
});

describe("seeing awards", () => {
	test("the feed has the counts of every post on the page", async () => {
		const [first, second] = [await makePost(author), await makePost(author)];
		const user = await giver();
		await give(user, first);
		await give(user, second, "nice", 50);
		const { items } = await getJson<{ items: Post[] }>(
			"/api/social/feed?scope=all",
			reader
		);
		const awardsOf = (id: string) =>
			items.find((post) => post.id === id)?.awards;
		expect(awardsOf(first)).toEqual([{ award: "helpful", count: 1 }]);
		expect(awardsOf(second)).toEqual([{ award: "nice", count: 1 }]);
	});

	test("a guestbook entry takes them too", async () => {
		const id = await makeWallComment(author, reader);
		expect((await give(await giver(), id)).status).toBe(200);
		expect((await read(id, reader)).awards).toHaveLength(1);
	});

	test("who gave them, newest first, page by page", async () => {
		const id = await makePost(author);
		const [one, two] = [await giver(), await giver()];
		await give(one, id);
		await give(two, id, "nice", 50);
		const first = await getJson<Givers>(`${url(id)}?limit=1`, null);
		expect(first.items).toMatchObject([
			{ award: "nice", player: { steamId: two.steamId } },
		]);
		const next = await getJson<Givers>(
			`${url(id)}?limit=1&cursor=${first.nextCursor}`,
			null
		);
		expect(next.items).toMatchObject([
			{ award: "helpful", player: { steamId: one.steamId } },
		]);
		expect(next.nextCursor).toBeNull();
	});

	test("without players the reader blocked", async () => {
		const id = await makePost(author);
		const [user, viewer] = [await giver(), await makeUser()];
		await give(user, id);
		await BlockModel.create({
			blockedId: oid(user.id),
			blockerId: oid(viewer.id),
		});
		expect((await getJson<Givers>(url(id), viewer)).items).toEqual([]);
		expect((await getJson<Givers>(url(id), reader)).items).toHaveLength(1);
	});

	test("not for a removed post", async () => {
		const id = await makePost(author);
		await give(await giver(), id);
		await removeContent(mod, "post", id);
		expect((await call("GET", url(id), reader)).status).toBe(404);
	});
});

test("the author hears which award it was, and for which post", async () => {
	const id = await makePost(author, "How to build a ramp");
	const user = await giver();
	await give(user, id);
	const [note, ...rest] = await notes(id);
	expect(rest).toEqual([]);
	expect(note).toMatchObject({ category: "activity", title: "New Award" });
	expect(String(note?.recipientId)).toBe(author.id);
	expect(String(note?.senderId)).toBe(user.id);
	expect(note?.message).toContain(
		'gave your post the Helpful award: "How to build a ramp"'
	);
	expect(note?.payload).toMatchObject({ href: `/activity/${id}` });
});
