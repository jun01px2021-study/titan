// Reposts and quotes over HTTP (#789): PUT /api/social/posts/:id/repost, a
// `quotedPostId` on both ways to post, and the feed of a guild.
import { beforeAll, describe, expect, test } from "bun:test";

import type { FeedPost } from "../../services/social/posts";
import {
	call,
	callApi,
	crew,
	errorCode,
	makeUser,
	registerGuildTestDb,
	type TestUser,
} from "../guilds-test-kit";

registerGuildTestDb();

let guild: Awaited<ReturnType<typeof crew>>["guild"];
let member: TestUser;
let officer: TestUser;
let outsider: TestUser;

beforeAll(async () => {
	({ guild, member, officer } = await crew());
	outsider = await makeUser();
}, 60_000);

async function write(user: TestUser, body: Record<string, unknown>) {
	const res = await callApi("POST", "/api/social/posts", user, { body });
	expect(res.status).toBe(201);
	return ((await res.json()) as { post: FeedPost }).post;
}

const guildPost = (user: TestUser, body: Record<string, unknown>) =>
	call("POST", `/${guild.tag}/posts`, user, { body });

const repost = (user: TestUser | null, postId: string, reposted = true) =>
	callApi("PUT", `/api/social/posts/${postId}/repost`, user, {
		body: { reposted },
	});

async function guildFeed(user: TestUser) {
	const res = await callApi("GET", "/api/social/feed?scope=guild", user);
	expect(res.status).toBe(200);
	return ((await res.json()) as { items: FeedPost[] }).items;
}

describe("PUT /posts/:id/repost", () => {
	test("reposts and undoes, for a signed-in player", async () => {
		const { id } = await write(outsider, { content: "Repost this one" });
		expect((await repost(null, id)).status).toBe(401);
		const on = await repost(member, id);
		expect(on.status).toBe(200);
		expect(await on.json()).toEqual({ repostCount: 1, reposted: true });
		const off = await repost(member, id, false);
		expect(await off.json()).toEqual({ repostCount: 0, reposted: false });
	});

	test("a guild-only post stays there, and does not exist for others", async () => {
		const res = await guildPost(member, {
			content: "Between us",
			guildOnly: true,
		});
		const { post } = (await res.json()) as { post: FeedPost };
		const inside = await repost(officer, post.id);
		expect(inside.status).toBe(400);
		expect(await errorCode(inside)).toBe("NOT_SHAREABLE");
		expect((await repost(outsider, post.id)).status).toBe(404);
	});

	test("the guild's feed shows what its members reposted", async () => {
		const { id } = await write(outsider, { content: "From outside" });
		const listed = async () =>
			(await guildFeed(officer)).filter((post) => post.id === id);
		expect(await listed()).toEqual([]);
		await repost(member, id);
		const posts = await listed();
		expect(posts).toHaveLength(1);
		expect(posts[0]?.repost?.by.id).toBe(member.id);
	});
});

describe("quoting", () => {
	test("the new post comes back with its card", async () => {
		const { id } = await write(outsider, { content: "Quote this one" });
		const post = await write(member, {
			content: "Look at this",
			quotedPostId: id,
		});
		expect(post.quote?.post?.id).toBe(id);
		const bad = await callApi("POST", "/api/social/posts", member, {
			body: { content: "Look at what", quotedPostId: "nonsense" },
		});
		expect(bad.status).toBe(400);
	});

	test("a guild-only quote is neither counted nor told outside", async () => {
		const { id } = await write(outsider, { content: "Talked about inside" });
		const res = await guildPost(member, {
			content: "What do we think",
			guildOnly: true,
			quotedPostId: id,
		});
		expect(res.status).toBe(201);
		const { post } = (await res.json()) as { post: FeedPost };
		expect(post.quote?.post?.id).toBe(id);
		const read = await callApi("GET", `/api/social/posts/${id}`, outsider);
		const body = (await read.json()) as { post: FeedPost };
		expect(body.post.quoteCount).toBe(0);
		const told = await callApi("GET", "/api/core/notifications", outsider);
		expect(await told.text()).not.toContain(post.id);
	});
});
