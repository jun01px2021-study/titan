// The Pet slot of the website's loadout over HTTP (#1608): staff have it
// before pets are out, so they can test them; players do not.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/routes/inventory/loadout-pets.routes.test.ts
import { afterAll, beforeEach, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { PET_SLOT_ID, PETS_PUBLIC } from "@hype/contracts/pets";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { mongoose, ProfileModel } = await import("@hype/db");
const { createApp } = await import("../../app");
const { ENV } = await import("../../env.server");
const { auth } = await import("../../services");

const app = createApp();
let n = 76_561_198_330_000_000n;

/** The session cookie of a new account with `role`. */
async function signIn(role: string): Promise<string> {
	n += 1n;
	const steamId = String(n);
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `pets-${steamId.slice(-5)}`,
			role,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `Pets ${steamId.slice(-5)}`,
		steamId,
		userId: user.id,
	});
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`;
}

/** Whether each preset of the account's loadout has the Pet slot. */
async function petSlots(role: string): Promise<boolean[]> {
	const res = await app.request("/api/inventory/loadout", {
		headers: { cookie: await signIn(role) },
	});
	expect(res.status).toBe(200);
	const { presets } = (await res.json()) as {
		presets: { slots: { slot: number }[] }[];
	};
	expect(presets.length).toBeGreaterThan(0);
	return presets.map(({ slots }) =>
		slots.some(({ slot }) => slot === PET_SLOT_ID)
	);
}

beforeEach(clearTestDatabase);
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

test("staff have the Pet slot before the release", async () => {
	expect(new Set(await petSlots("mod"))).toEqual(new Set([true]));
	expect(new Set(await petSlots("admin"))).toEqual(new Set([true]));
});

test("a player has it only when pets are out", async () => {
	expect(new Set(await petSlots("user"))).toEqual(new Set([PETS_PUBLIC]));
});
