// GET /chat/throwback (#124): a random old line of the global chat, and the
// lines and players it must never show.
//
// Run: bun test src/services/game/players-chat/throwback.test.ts
import { beforeAll, beforeEach, expect, test } from "bun:test";
import {
	BanModel,
	ChatMessageModel,
	ProfileModel,
	RateLimitModel,
} from "@hype/db";
import { ChatThrowbackResponse } from "@hype/game-contract";

import type { App } from "../../../app";
import { markNetworkGag } from "../../chat/network-gags";
import { makeUser } from "../../commerce/test-helpers";
import { createSimServer } from "../testing/sim";
import { A, B, getJson, resetPlayersChat, setupPlayersChat } from "./testing";

let app: App;

beforeAll(async () => {
	app = await setupPlayersChat();
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	await Promise.all([
		BanModel.deleteMany({}),
		ChatMessageModel.deleteMany({}),
		RateLimitModel.deleteMany({}),
	]);
});

const OLD = new Date("2026-02-03T12:00:00.000Z");
const TEXT = "that last wave was the best one yet";
const line = (more: Record<string, unknown> = {}) => ({
	channel: "global",
	createdAt: OLD,
	global: true,
	message: TEXT,
	steamId: A,
	...more,
});

async function throwback() {
	const { body, status } = await getJson(
		await createSimServer(app),
		"/chat/throwback"
	);
	expect(status).toBe(200);
	return ChatThrowbackResponse.parse(body).line;
}

test("shows an old public line with its author and day", async () => {
	await makeUser({}, { name: "\u0007FF0000Kiwi", steamId: A });
	await ChatMessageModel.create(line({ message: `{red}${TEXT}` }));
	expect(await throwback()).toEqual({
		date: "3 Feb 2026",
		name: "Kiwi",
		text: TEXT,
	});
});

test("leaves out short, new, local, command, link, mention, Discord and bubble lines", async () => {
	await makeUser({}, { name: "Kiwi", steamId: A });
	await ChatMessageModel.create([
		line({ message: "gg wp" }),
		line({ message: "x".repeat(200) }),
		line({ createdAt: new Date() }),
		line({ channel: "127.0.0.1:27015", global: false }),
		line({ message: `!gc ${TEXT}` }),
		line({ message: `/gc ${TEXT}` }),
		line({ message: `${TEXT} https://example.com` }),
		line({ message: `${TEXT} www.example.com` }),
		line({ message: `@kiwi ${TEXT}` }),
		line({ discordName: "Kiwi" }),
		line({ bubble: true }),
	]);
	expect(await throwback()).toBeNull();
});

test("never shows a private, banned, gagged or unknown player", async () => {
	await makeUser({}, { name: "Kiwi", steamId: A });
	await ChatMessageModel.create([line(), line({ steamId: B })]);
	const shown = async () => (await throwback())?.name ?? null;
	expect(await shown()).toBe("Kiwi");

	// The pool of lines stays for an hour; the player is read again each time.
	await ProfileModel.updateOne(
		{ steamId: A },
		{ $set: { "settings.privateProfile": true } }
	);
	expect(await shown()).toBeNull();
	await ProfileModel.updateOne(
		{ steamId: A },
		{ $set: { "settings.privateProfile": false } }
	);
	expect(await shown()).toBe("Kiwi");

	await markNetworkGag(A, { marks: ["gag"], on: true });
	expect(await shown()).toBeNull();
	await markNetworkGag(A, { marks: ["gag"], on: false });

	await BanModel.create({ permanent: true, reason: "test", steamId: A });
	expect(await shown()).toBeNull();
});

test("a line that staff deleted is gone at once", async () => {
	await makeUser({}, { name: "Kiwi", steamId: A });
	await ChatMessageModel.create(line());
	expect(await throwback()).not.toBeNull();
	await ChatMessageModel.deleteMany({});
	expect(await throwback()).toBeNull();
});
