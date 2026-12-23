// HTTP checks of PUT /api/me/profile-sections (#1613) through the real app and
// Better Auth sessions: only the signed-in owner saves, and only known ids.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { createHmac } from "node:crypto";

import { PROFILE_SECTIONS_PATH } from "@hype/contracts/profile-sections";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { mongoose, ProfileModel } = await import("@hype/db");
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const STEAM_ID = "76561198330000001";

async function signedInCookie(): Promise<string> {
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${STEAM_ID}@steam.invalid`,
			emailVerified: false,
			name: "sections",
			steamId: STEAM_ID,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: "sections",
		steamId: STEAM_ID,
		userId: new mongoose.Types.ObjectId(user.id),
	});
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`;
}

const save = (body: unknown, cookie?: string) =>
	app.request(PROFILE_SECTIONS_PATH, {
		body: JSON.stringify(body),
		headers: {
			"content-type": "application/json",
			origin: ORIGIN,
			...(cookie ? { cookie } : {}),
		},
		method: "PUT",
	});

const savedOrder = async () =>
	(await ProfileModel.findOne({ steamId: STEAM_ID }).lean())?.settings
		?.profileSections;

beforeAll(async () => {
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

test("the owner saves an order and goes back to the default", async () => {
	const cookie = await signedInCookie();
	expect((await save({ order: ["status"] })).status).toBe(401);

	const res = await save({ order: ["status", "badges"] }, cookie);
	expect(res.status).toBe(200);
	expect(await res.json()).toEqual({ order: ["status", "badges"] });
	expect(await savedOrder()).toEqual(["status", "badges"]);

	for (const order of [["nope"], ["status", "status"]]) {
		// biome-ignore lint/performance/noAwaitInLoops: one save after the other
		expect((await save({ order }, cookie)).status).toBe(400);
	}
	// Nobody saves for somebody else: the body takes no player.
	expect((await save({ order: [], steamId: "1" }, cookie)).status).toBe(400);
	expect(await savedOrder()).toEqual(["status", "badges"]);

	expect((await save({ order: [] }, cookie)).status).toBe(200);
	expect(await savedOrder()).toBeUndefined();
});
