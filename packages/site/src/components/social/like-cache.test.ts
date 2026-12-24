import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";

import { postCountsKey, replyCountsKey } from "@/lib/live/query-keys";

import type { LiveCounts } from "./known-counts";
import { type Likes, saveLike, showLike, withOwnLikes } from "./like-cache";

const FEED = ["social", "feed", "all"];
const PROFILE = ["social", "profile", "ann"];
const REPLIES = ["social", "replies", "ann"];
const COMMENTS = ["social", "comments", "p1"];
const GUILD = ["guilds", "red", "posts"];
const THREAD = ["forum", "thread", "t1"];

const post = (id: string, likeCount = 4, liked = false) => ({
	id,
	likeCount,
	liked,
	text: `Post ${id}`,
});
const counts = (id: string, likeCount: number): LiveCounts => ({
	commentCount: 3,
	id,
	likeCount,
});

/** A read whose answer comes when the test says so. */
function laterAnswer<T>() {
	let land: (value: T) => void = () => undefined;
	const promise = new Promise<T>((done) => {
		land = done;
	});
	return { land: (value: T) => land(value), promise };
}

/** What the button shows before and after a press. */
const BEFORE: Likes = { count: 4, liked: false };
const PRESSED: Likes = { count: 5, liked: true };

let client: QueryClient;

beforeEach(() => {
	client = new QueryClient();
});
afterEach(() => {
	client.clear();
});

/** Every shape a post or comment is kept in. */
function fill() {
	client.setQueryData(FEED, {
		pageParams: [undefined, "next"],
		pages: [
			{ items: [post("p0")], pinned: [post("p1")] },
			{ items: [post("p1"), post("p2")] },
		],
	});
	client.setQueryData(GUILD, {
		pageParams: [undefined],
		pages: [{ items: [], pinned: post("p1") }],
	});
	client.setQueryData(REPLIES, {
		pages: [{ items: [{ post: post("p1"), reply: post("c1") }] }],
	});
	client.setQueryData(COMMENTS, { items: [post("c1"), post("c2")] });
	client.setQueryData(THREAD, {
		replies: [{ id: "r1", liked: false, likes: 4 }],
	});
}

const everything = () =>
	[FEED, GUILD, REPLIES, COMMENTS, THREAD].map((key) =>
		client.getQueryData(key)
	);

describe("a like in the cached lists", () => {
	test("shows in every list that has the post", () => {
		fill();
		showLike(client, { id: "p1" }, PRESSED);
		const liked = post("p1", 5, true);
		expect(client.getQueryData<unknown>(FEED)).toEqual({
			pageParams: [undefined, "next"],
			pages: [
				{ items: [post("p0")], pinned: [liked] },
				{ items: [liked, post("p2")] },
			],
		});
		expect(client.getQueryData<unknown>(GUILD)).toEqual({
			pageParams: [undefined],
			pages: [{ items: [], pinned: liked }],
		});
		expect(client.getQueryData<unknown>(REPLIES)).toEqual({
			pages: [{ items: [{ post: liked, reply: post("c1") }] }],
		});
	});

	test("a comment and a forum reply too", () => {
		fill();
		showLike(client, { id: "c1" }, PRESSED);
		showLike(client, { id: "r1" }, PRESSED);
		expect(client.getQueryData<unknown>(COMMENTS)).toEqual({
			items: [post("c1", 5, true), post("c2")],
		});
		expect(client.getQueryData<unknown>(THREAD)).toEqual({
			replies: [{ id: "r1", liked: true, likes: 5 }],
		});
	});

	test("other lists are left alone, and a changed one keeps its age", () => {
		const updatedAt = Date.now() - 60_000;
		client.setQueryData(FEED, [post("p1")], { updatedAt });
		const other = client.setQueryData(PROFILE, [post("p2")]);
		showLike(client, { id: "p1" }, PRESSED);
		expect(client.getQueryData<unknown>(PROFILE)).toBe(other);
		expect(client.getQueryState(FEED)?.dataUpdatedAt).toBe(updatedAt);
	});

	test("a list that must be read again still must", async () => {
		client.setQueryData(FEED, [post("p1")]);
		await client.invalidateQueries({ queryKey: FEED });
		showLike(client, { id: "p1" }, PRESSED);
		expect(client.getQueryState(FEED)?.dataUpdatedAt).toBe(0);
	});

	test("a list that already has the like does not count it twice", () => {
		client.setQueryData(FEED, [post("p1", 5, true)]);
		showLike(client, { id: "p1" }, PRESSED);
		expect(client.getQueryData<unknown>(FEED)).toEqual([post("p1", 5, true)]);
	});

	test("a failed save puts everything back", () => {
		fill();
		client.setQueryData(postCountsKey("p1"), counts("p1", 6));
		const before = structuredClone(everything());
		showLike(client, { id: "p1" }, PRESSED);
		expect(everything()).not.toEqual(before);
		showLike(client, { id: "p1" }, BEFORE);
		expect(everything()).toEqual(before);
		expect(client.getQueryData<unknown>(postCountsKey("p1"))).toEqual(
			counts("p1", 6)
		);
		expect(withOwnLikes(client, post("p1"))).toEqual(post("p1"));
	});

	test("the post author's like marks the comment, and takes it off", () => {
		const of = { asPostAuthor: true, id: "c1" };
		client.setQueryData(COMMENTS, [
			{ ...post("c1"), likedByPostAuthor: false },
		]);
		showLike(client, of, PRESSED);
		expect(client.getQueryData<unknown>(COMMENTS)).toEqual([
			{ ...post("c1", 5, true), likedByPostAuthor: true },
		]);
		showLike(client, of, BEFORE);
		expect(client.getQueryData<unknown>(COMMENTS)).toEqual([
			{ ...post("c1"), likedByPostAuthor: false },
		]);
	});
});

describe("a like and the live counts", () => {
	test("the number moves with the lists; the comments stay", () => {
		client.setQueryData(postCountsKey("p1"), counts("p1", 9));
		client.setQueryData(replyCountsKey("p1"), counts("p1", 9));
		showLike(client, { id: "p1" }, PRESSED);
		for (const key of [postCountsKey("p1"), replyCountsKey("p1")]) {
			expect(client.getQueryData<unknown>(key)).toEqual(counts("p1", 10));
		}
	});

	test("counts nobody asked for are not made up", () => {
		showLike(client, { id: "p1" }, PRESSED);
		expect(client.getQueryData<unknown>(postCountsKey("p1"))).toBeUndefined();
	});

	test("an answer that was on its way when it was pressed is dropped", async () => {
		const key = postCountsKey("p1");
		client.setQueryData(key, counts("p1", 4));
		const answer = laterAnswer<LiveCounts>();
		const read = client
			.fetchQuery({ queryFn: () => answer.promise, queryKey: key })
			.catch(() => null);
		showLike(client, { id: "p1" }, PRESSED);
		answer.land(counts("p1", 4));
		await read;
		expect(client.getQueryData<unknown>(key)).toEqual(counts("p1", 5));
	});

	test("the very first answer too, when it was on its way", async () => {
		const key = postCountsKey("p1");
		const answer = laterAnswer<LiveCounts>();
		const read = client
			.fetchQuery({ queryFn: () => answer.promise, queryKey: key })
			.catch(() => null);
		showLike(client, { id: "p1" }, PRESSED);
		answer.land(counts("p1", 4));
		await read;
		expect(client.getQueryData<unknown>(key)).toBeUndefined();
		// The next read is newer than the like.
		await client.fetchQuery({
			queryFn: () => counts("p1", 5),
			queryKey: key,
		});
		expect(client.getQueryData<unknown>(key)).toEqual(counts("p1", 5));
	});
});

describe("the saved like", () => {
	const SAVED: Likes = { count: 12, liked: true };

	test("the server's count goes everywhere", () => {
		client.setQueryData(FEED, [post("p1")]);
		client.setQueryData(postCountsKey("p1"), counts("p1", 9));
		showLike(client, { id: "p1" }, PRESSED);
		saveLike(client, { id: "p1" }, SAVED);
		expect(client.getQueryData<unknown>(FEED)).toEqual([post("p1", 12, true)]);
		expect(client.getQueryData<unknown>(postCountsKey("p1"))).toEqual(
			counts("p1", 12)
		);
	});

	test("a list read before the like was saved gets it when it lands", async () => {
		const answer = laterAnswer<ReturnType<typeof post>[]>();
		const read = client.fetchQuery({
			queryFn: () => answer.promise,
			queryKey: FEED,
		});
		showLike(client, { id: "p1" }, PRESSED);
		saveLike(client, { id: "p1" }, SAVED);
		answer.land([post("p1"), post("p2")]);
		await read;
		expect(client.getQueryData<unknown>(FEED)).toEqual([
			post("p1", 12, true),
			post("p2"),
		]);
		// Only that one read: the next answer is newer than the like.
		client.setQueryData(FEED, [post("p1", 11)]);
		expect(client.getQueryData<unknown>(FEED)).toEqual([post("p1", 11)]);
	});
});

describe("a page the server drew before the like", () => {
	test("gets the like back", () => {
		const page = { comments: [post("c1")], post: post("p1") };
		expect(withOwnLikes(client, page)).toBe(page);
		saveLike(client, { id: "p1" }, PRESSED);
		expect(withOwnLikes(client, page)).toEqual({
			comments: [post("c1")],
			post: post("p1", 5, true),
		});
	});

	test("a page that knows the like keeps its own, newer count", () => {
		saveLike(client, { id: "p1" }, PRESSED);
		const page = post("p1", 8, true);
		expect(withOwnLikes(client, page)).toBe(page);
	});
});
