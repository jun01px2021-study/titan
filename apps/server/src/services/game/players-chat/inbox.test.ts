// The in-game inbox (#1933): the list with its search, pages and unread count,
// marking one or all read, and the presence rule.
import { beforeAll, beforeEach, expect, test } from "bun:test";

import { mongoose, NotificationModel, ProfileModel } from "@hype/db";
import type {
	GameInboxReadResult,
	GameInboxResponse,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { A, B, C, getJson, resetPlayersChat } from "./testing";

const NOW = Date.UTC(2026, 11, 1, 12);

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["Notification"]);
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
});

async function twoPlayers(): Promise<SimServer> {
	const sim = await createSimServer(app);
	sim.connect(A, "Alpha");
	sim.connect(B, "Bravo");
	await sim.heartbeat();
	await sim.flush();
	await NotificationModel.deleteMany({});
	return sim;
}

async function userOf(steamId: string) {
	const profile = await ProfileModel.findOne({ steamId }).lean();
	if (!profile?.userId) {
		throw new Error(`no account for ${steamId}`);
	}
	return profile.userId;
}

/** A notification for Alpha, `minutes` before NOW. */
async function tell(minutes: number, extra: Record<string, unknown> = {}) {
	return await NotificationModel.create({
		createdAt: new Date(NOW - minutes * 60_000),
		message: "Your order has arrived.",
		push: false,
		recipientId: await userOf(A),
		title: "Shop",
		type: "shop.order",
		...extra,
	});
}

const list = (sim: SimServer, query = "", steamId = A) =>
	getJson<GameInboxResponse>(sim, `/players/${steamId}/inbox${query}`);

async function post(sim: SimServer, sent: object, steamId: string) {
	const res = await sim.request("POST", `/players/${steamId}/inbox/read`, sent);
	return {
		body: (await res.json()) as GameInboxReadResult,
		status: res.status,
	};
}

const markRead = (sim: SimServer, id: string, steamId = A) =>
	post(sim, { id }, steamId);

test("lists newest first, in plain words, with the unread count", async () => {
	const sim = await twoPlayers();
	const system = await tell(5, { payload: { href: "/shop" } });
	const social = await tell(1, {
		message: 'Bravo replied to your comment: "a **bold** word"',
		read: true,
		senderId: await userOf(B),
		title: "New reply",
		type: "social.reply",
	});

	const { body, status } = await list(sim);
	expect(status).toBe(200);
	expect(body.unread).toBe(1);
	expect(body.nextCursor).toBeNull();
	expect(body.items[0]).toMatchObject({
		at: NOW / 1000 - 60,
		id: String(social._id),
		read: true,
		text: 'Bravo replied to your comment: "a bold word"',
		title: "",
	});
	expect(body.items[1]).toEqual({
		at: NOW / 1000 - 300,
		id: String(system._id),
		link: "/shop",
		read: false,
		text: "Your order has arrived.",
		title: "Shop",
	});
	expect((await list(sim, "", B)).body.items).toEqual([]);
});

test("searches and pages like the website", async () => {
	const sim = await twoPlayers();
	await Promise.all(
		[1, 2, 3].map((minutes) => tell(minutes, { message: `Row ${minutes}.` }))
	);
	await tell(4, { message: "A Golden Pan.", title: "Drop" });

	const first = (await list(sim, "?limit=2")).body;
	expect(first.items.map((n) => n.text)).toEqual(["Row 1.", "Row 2."]);
	const cursor = encodeURIComponent(first.nextCursor ?? "");
	const second = (await list(sim, `?limit=2&cursor=${cursor}`)).body;
	expect(second.items.map((n) => n.text)).toEqual(["Row 3.", "A Golden Pan."]);
	expect(second.nextCursor).toBeNull();

	const found = (await list(sim, "?q=golden")).body;
	expect(found.items.map((n) => n.title)).toEqual(["Drop"]);
	expect(found.unread).toBe(4);
	expect((await list(sim, "?cursor=nonsense")).status).toBe(400);
});

test("marks one read, only the player's own, and can be repeated", async () => {
	const sim = await twoPlayers();
	const row = await tell(1);
	const id = String(row._id);
	await tell(2);

	// Bravo names Alpha's notification: nothing happens.
	expect((await markRead(sim, id, B)).body).toEqual({ unread: 0 });
	expect((await NotificationModel.findById(id).lean())?.read).toBe(false);

	expect(await markRead(sim, id)).toEqual({ body: { unread: 1 }, status: 200 });
	expect(await markRead(sim, id)).toEqual({ body: { unread: 1 }, status: 200 });
	const read = await NotificationModel.findById(id).lean();
	expect(read).toMatchObject({ read: true, viewed: true });
});

test("marks all read, only the player's own (#2029)", async () => {
	const sim = await twoPlayers();
	await tell(1);
	await tell(2);
	const other = await tell(3, { recipientId: await userOf(B) });

	const done = { body: { unread: 0 }, status: 200 };
	expect(await post(sim, { all: true }, A)).toEqual(done);
	expect(await post(sim, { all: true }, A)).toEqual(done);
	const unread = await NotificationModel.find({ read: false }).lean();
	expect(unread.map((row) => String(row._id))).toEqual([String(other._id)]);
	expect((await post(sim, { all: false }, A)).status).toBe(400);
	expect((await post(sim, { all: true }, C)).status).toBe(403);
});

test("only for a player on the calling server", async () => {
	const sim = await twoPlayers();
	const id = String(new mongoose.Types.ObjectId());
	expect((await list(sim, "", C)).status).toBe(403);
	expect((await markRead(sim, id, C)).status).toBe(403);
	expect((await markRead(sim, "nope")).status).toBe(400);
});
