// Settings > Connections, "Show me as my Titan player in chat" (titantf/titan
// #2003): on until the player turns it off here or with /sharing, only on their
// own Discord link, and apart from the bot's opt-in lookups.
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Connections } from "@hype/contracts/core";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { routeHarness, type TestUser } from "../../testing/route-harness";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { AccountModel, mongoose } = await import("@hype/db");
const { app, get, makeUser, origin } = await routeHarness();

const PATH = "/api/core/settings/connections";

beforeAll(async () => {
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const link = (owner: TestUser, providerId: string) =>
	AccountModel.create({
		accountId: `${providerId}-${owner.steamId}`,
		providerId,
		userId: new mongoose.Types.ObjectId(owner.id),
	});

const patch = (as: TestUser, provider: string, body: unknown) =>
	app.request(`${PATH}/${provider}`, {
		body: JSON.stringify(body),
		headers: {
			"content-type": "application/json",
			cookie: as.cookie,
			origin,
		},
		method: "PATCH",
	});

const shown = async (who: TestUser) =>
	(await get<Connections>(PATH, who)).body.discord?.showInChat;

test("the chat switch: on at first, kept when changed, only mine", async () => {
	const a = await makeUser();
	const b = await makeUser();
	await Promise.all([link(a, "discord"), link(b, "discord")]);
	expect(await shown(a)).toBe(true);

	const off = await patch(a, "discord", { showInChat: false });
	expect(off.status).toBe(200);
	expect(await off.json()).toEqual({
		messageMe: false,
		showInChat: false,
		showOnProfile: false,
	});
	expect(await shown(a)).toBe(false);
	expect(await shown(b)).toBe(true);
});

test("it follows a /sharing that is off, and never turns sharing on", async () => {
	const a = await makeUser();
	const row = await link(a, "discord");
	await AccountModel.updateOne(
		{ _id: row._id },
		{ $set: { shareRank: false } }
	);
	expect(await shown(a)).toBe(false);

	expect((await patch(a, "discord", { showInChat: true })).status).toBe(200);
	expect(await shown(a)).toBe(true);
	expect((await AccountModel.findById(row._id).lean())?.shareRank).toBe(false);
});

test("a GitHub link has no chat switch", async () => {
	const a = await makeUser();
	await link(a, "github");
	expect((await patch(a, "github", { showInChat: false })).status).toBe(400);
});
