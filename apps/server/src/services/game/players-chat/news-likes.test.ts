// GET /players/:id/news and POST /players/:id/news/:newsId/like (#341): the
// `!news` menu shows and sets the likes of the website post of an update.
import { beforeAll, beforeEach, expect, test } from "bun:test";

import {
	BlogPostModel,
	PostLikeModel,
	PostModel,
	UpdateEntryModel,
} from "@hype/db";
import type {
	PlayerNewsLikeResponse,
	PlayerNewsResponse,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import {
	A,
	B,
	getJson,
	PLAYERS_CHAT_MODELS,
	resetPlayersChat,
} from "./testing";

const HOUR_MS = 3_600_000;

let app: App;
let sim: SimServer;
let origin: string;

beforeAll(async () => {
	app = await setupGameTests([...PLAYERS_CHAT_MODELS, "Post", "PostLike"]);
	// After the setup: it reads the typed env, which the setup fills.
	({ SITE_ORIGIN: origin } = await import("../../../lib/site"));
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	sim = await createSimServer(app);
	sim.connect(A, "Alpha");
	await sim.heartbeat();
	await sim.flush();
});

/** An update that shows in game from `fromMs` until `untilMs` from now. */
const update = (
	title: string,
	fromMs: number,
	untilMs: number,
	more: Record<string, unknown>
) => {
	const slug = `${title.toLowerCase()}-${crypto.randomUUID()}`;
	return UpdateEntryModel.create({
		date: new Date(Date.now() + fromMs),
		game: {
			endsAt: new Date(Date.now() + untilMs),
			startsAt: new Date(Date.now() + fromMs),
		},
		slug,
		source: { id: slug, kind: "titan", url: `/updates/${slug}` },
		summary: title,
		title,
		type: "update",
		...more,
	});
};

/** A published blog post with its feed post, and the update that links to it. */
async function blogNews(endsInMs = HOUR_MS) {
	const post = await PostModel.create({ kind: "blog", likeCount: 0 });
	const blog = await BlogPostModel.create({
		feedPostId: post._id,
		title: "Update",
		visible: true,
	});
	const news = await update("Update", -2 * HOUR_MS, endsInMs, {
		link: `${origin}/blog/${blog._id}`,
	});
	return { newsId: String(news._id), postId: post._id };
}

const like = (steamId: string, newsId: string, liked: boolean) =>
	sim.request("POST", `/players/${steamId}/news/${newsId}/like`, { liked });

async function newsItem() {
	const res = await getJson<PlayerNewsResponse>(sim, `/players/${A}/news`);
	expect(res.status).toBe(200);
	expect(res.body.items).toHaveLength(1);
	return res.body.items[0];
}

test("a like from the game is the website's like, and so is an unlike", async () => {
	const { newsId, postId } = await blogNews();
	expect(await newsItem()).toMatchObject({
		id: newsId,
		likeable: true,
		likeCount: 0,
		liked: false,
		title: "Update",
	});

	// The same like sent twice counts once.
	for (let i = 0; i < 2; i += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: the second like must come after the first
		const res = await like(A, newsId, true);
		expect(res.status).toBe(200);
		expect((await res.json()) as PlayerNewsLikeResponse).toEqual({
			likeCount: 1,
			liked: true,
		});
	}
	expect(await PostLikeModel.countDocuments({ postId, steamId: A })).toBe(1);
	expect((await PostModel.findById(postId).lean())?.likeCount).toBe(1);
	expect(await newsItem()).toMatchObject({ likeCount: 1, liked: true });

	const off = await like(A, newsId, false);
	expect((await off.json()) as PlayerNewsLikeResponse).toEqual({
		likeCount: 0,
		liked: false,
	});
	expect(await PostLikeModel.countDocuments({ postId })).toBe(0);
	expect(await newsItem()).toMatchObject({ likeCount: 0, liked: false });
});

test("an update with likes of its own (an old patch note) is liked there", async () => {
	const post = await PostModel.create({ kind: "patch", likeCount: 4 });
	const news = await update("Patch", -HOUR_MS, HOUR_MS, {
		feedPostId: post._id,
	});
	expect(await newsItem()).toMatchObject({
		likeable: true,
		likeCount: 4,
		link: `${origin}/updates/${news.slug}`,
	});
	expect((await like(A, String(news._id), true)).status).toBe(200);
	expect((await PostModel.findById(post._id).lean())?.likeCount).toBe(5);
});

test("an update without a website post has nothing to like", async () => {
	const news = await update("Elsewhere", -HOUR_MS, HOUR_MS, {
		link: "https://example.com/blog/412",
	});
	expect(await newsItem()).toMatchObject({ likeable: false, likeCount: 0 });
	expect((await like(A, String(news._id), true)).status).toBe(409);
});

test("ended news and a player who is not on the server are refused", async () => {
	const ended = await blogNews(-HOUR_MS);
	expect((await like(A, ended.newsId, true)).status).toBe(404);
	const live = await blogNews();
	expect((await like(B, live.newsId, true)).status).toBe(403);
	expect(await PostLikeModel.countDocuments({})).toBe(0);
});
