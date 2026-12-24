// Paid highlights of activity posts (#345) over HTTP: the price is charged
// once, only for the author's own post, never while one is running, and staff
// can take a highlight away.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
	POST_HIGHLIGHT_GEMS,
	POST_HIGHLIGHT_HOURS,
} from "@hype/contracts/social-limits";

import {
	makePost,
	makeWallComment,
	SOCIAL_STAFF,
} from "../../testing/staff-content-fixtures";
import {
	call,
	codeOf,
	db,
	getJson,
	logged,
	makeUser,
	newId,
	oid,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../testing/staff-content-harness";

const { LedgerEntryModel, PostModel, ProfileModel } = db;

const HOUR_MS = 3_600_000;

let alice: TestUser;
let bob: TestUser;
let mod: TestUser;

beforeAll(async () => {
	({ alice, bob, mod } = await setUpCast());
}, 60_000);

afterAll(tearDown, 60_000);

interface Post {
	canHighlight: boolean;
	highlightedUntil: string | null;
}

const buy = (
	user: TestUser | null,
	id: string,
	gems: number = POST_HIGHLIGHT_GEMS
) => call("POST", `/api/social/posts/${id}/highlight`, user, { gems });

const takeAway = (user: TestUser | null, id: string) =>
	call("DELETE", `${SOCIAL_STAFF}/posts/${id}/highlight`, user);

const setGems = (user: TestUser, gems: number) =>
	ProfileModel.updateOne({ userId: user.id }, { $set: { gems } });

const gemsOf = async (user: TestUser) =>
	(await ProfileModel.findOne({ userId: user.id }).lean())?.gems;

const read = async (id: string, user: TestUser | null) =>
	(await getJson<{ post: Post }>(`/api/social/posts/${id}`, user)).post;

/**
 * A post of alice's, who can pay for three highlights. She is a new player each
 * time: one player may ask for only ten highlights a minute.
 */
async function postAndGems() {
	alice = await makeUser();
	await setGems(alice, POST_HIGHLIGHT_GEMS * 3);
	return makePost(alice);
}

const charges = (id: string) =>
	LedgerEntryModel.countDocuments({ reason: "social.highlight", refId: id });

describe("buying a highlight", () => {
	test("costs the price once, and everyone sees it for a day", async () => {
		const id = await postAndGems();
		expect(await read(id, alice)).toMatchObject({
			canHighlight: true,
			highlightedUntil: null,
		});
		expect((await read(id, bob)).canHighlight).toBe(false);

		const from = Date.now();
		const res = await buy(alice, id);
		expect(res.status).toBe(200);
		const { highlightedUntil } = (await res.json()) as Post;
		const hours = (Date.parse(highlightedUntil ?? "") - from) / HOUR_MS;
		expect(hours).toBeCloseTo(POST_HIGHLIGHT_HOURS, 1);
		expect(await gemsOf(alice)).toBe(POST_HIGHLIGHT_GEMS * 2);
		expect(await charges(id)).toBe(1);
		for (const user of [alice, bob, null]) {
			// biome-ignore lint/performance/noAwaitInLoops: one read per case
			expect(await read(id, user)).toMatchObject({
				canHighlight: false,
				highlightedUntil,
			});
		}
	});

	test("two taps at the same moment are charged once", async () => {
		const id = await postAndGems();
		const answers = await Promise.all([buy(alice, id), buy(alice, id)]);
		expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
		expect(await gemsOf(alice)).toBe(POST_HIGHLIGHT_GEMS * 2);
		expect(await charges(id)).toBe(1);
	});

	test("not while one is running, but again once it has ended", async () => {
		const id = await postAndGems();
		await buy(alice, id);
		const early = await buy(alice, id);
		expect(early.status).toBe(409);
		expect(await codeOf(early)).toBe("HIGHLIGHT_RUNNING");
		expect(await charges(id)).toBe(1);

		await PostModel.updateOne(
			{ _id: id },
			{ $set: { highlightedUntil: new Date(Date.now() - 1000) } }
		);
		expect(await read(id, alice)).toMatchObject({
			canHighlight: true,
			highlightedUntil: null,
		});
		expect((await buy(alice, id)).status).toBe(200);
		expect(await charges(id)).toBe(2);
	});

	test("too few gems: nothing is charged or highlighted", async () => {
		const id = await postAndGems();
		await setGems(alice, POST_HIGHLIGHT_GEMS - 1);
		const res = await buy(alice, id);
		expect(res.status).toBe(400);
		expect(await codeOf(res)).toBe("INSUFFICIENT_FUNDS");
		expect(await gemsOf(alice)).toBe(POST_HIGHLIGHT_GEMS - 1);
		expect(await charges(id)).toBe(0);
		expect((await read(id, alice)).highlightedUntil).toBeNull();
	});

	test("another price than the one shown is refused", async () => {
		const id = await postAndGems();
		const res = await buy(alice, id, POST_HIGHLIGHT_GEMS - 1);
		expect(res.status).toBe(409);
		expect(await codeOf(res)).toBe("PRICE_CHANGED");
		expect(await charges(id)).toBe(0);
	});

	test("only your own post, and none in a guestbook", async () => {
		const id = await postAndGems();
		await setGems(bob, POST_HIGHLIGHT_GEMS);
		expect((await buy(null, id)).status).toBe(401);
		expect((await buy(bob, id)).status).toBe(403);
		expect((await buy(alice, newId())).status).toBe(404);
		const written = await makeWallComment(alice, bob);
		expect((await buy(alice, written)).status).toBe(403);
		expect(await gemsOf(bob)).toBe(POST_HIGHLIGHT_GEMS);
		expect(await gemsOf(alice)).toBe(POST_HIGHLIGHT_GEMS * 3);
	});
});

describe("staff take a highlight away", () => {
	test("players can't; it is logged once, without a refund", async () => {
		const id = await postAndGems();
		await buy(alice, id);
		expect((await takeAway(null, id)).status).toBe(401);
		expect((await takeAway(alice, id)).status).toBe(403);
		expect((await read(id, bob)).highlightedUntil).not.toBeNull();

		const res = await takeAway(mod, id);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ highlighted: false });
		expect((await takeAway(mod, id)).status).toBe(200);
		expect(await read(id, alice)).toMatchObject({
			canHighlight: false,
			highlightedUntil: null,
		});
		expect(await gemsOf(alice)).toBe(POST_HIGHLIGHT_GEMS * 2);
		const line = new RegExp(`removed the highlight of feed post ${id}`);
		expect(await logged(mod, line)).toBe(1);
		const doc = await PostModel.findById(id).lean();
		expect(String(doc?.highlightRemovedById)).toBe(String(oid(mod.id)));
	});

	test("the post can't be highlighted again", async () => {
		const id = await postAndGems();
		await buy(alice, id);
		await takeAway(mod, id);
		const res = await buy(alice, id);
		expect(res.status).toBe(409);
		expect(await codeOf(res)).toBe("HIGHLIGHT_REMOVED");
		expect(await charges(id)).toBe(1);
	});

	test("a post without one stays as it is", async () => {
		const id = await postAndGems();
		expect((await takeAway(mod, id)).status).toBe(200);
		expect((await read(id, alice)).canHighlight).toBe(true);
		expect((await takeAway(mod, newId())).status).toBe(404);
	});
});
