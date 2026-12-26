// HTTP checks of a preset per server (#169): setting it, taking it off, and
// that a player without one sees the loadout as before.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/routes/inventory/loadout-servers.routes.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { createHmac } from "node:crypto";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { GameServerModel, mongoose, ProfileModel } = await import("@hype/db");
const { createApp } = await import("../../app");
const { ENV } = await import("../../env.server");
const { auth } = await import("../../services");
const { createSimServer } = await import("../../services/game/testing/sim");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

let n = 76_561_198_340_000_000n;

/** A signed-in player with a profile; their session cookie. */
async function signIn(): Promise<string> {
	n += 1n;
	const steamId = String(n);
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `preset-${steamId.slice(-5)}`,
			role: "user",
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		gameSettings: { loadoutPreset: 1 },
		name: `Preset ${steamId.slice(-5)}`,
		steamId,
		userId: user.id,
	});
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`;
}

async function call(
	method: "GET" | "PUT",
	cookie: string | null,
	path: string,
	body?: unknown
) {
	const res = await app.request(`/api/inventory/loadout${path}`, {
		body: body ? JSON.stringify(body) : undefined,
		headers: {
			origin: ORIGIN,
			...(body ? { "content-type": "application/json" } : {}),
			...(cookie ? { cookie } : {}),
		},
		method,
	});
	const text = await res.text();
	return { json: text ? JSON.parse(text) : null, status: res.status };
}

beforeAll(async () => {
	await mongoose.connection.asPromise();
}, 60_000);
beforeEach(async () => {
	await clearTestDatabase();
});
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("PUT /api/inventory/loadout/servers/:serverId", () => {
	test("sets the preset of one server and takes it off again", async () => {
		const cookie = await signIn();
		const { serverId } = await createSimServer(app);
		const before = await call("GET", cookie, "");
		expect(before.status).toBe(200);
		expect(before.json).not.toHaveProperty("serverPresets");

		expect(
			await call("PUT", cookie, `/servers/${serverId.toUpperCase()}`, {
				preset: 0,
			})
		).toEqual({ json: { preset: 0, serverId }, status: 200 });
		expect((await call("GET", cookie, "")).json).toMatchObject({
			activePreset: 1,
			serverPresets: { [serverId]: 0 },
		});

		expect(
			await call("PUT", cookie, `/servers/${serverId}`, { preset: null })
		).toEqual({ json: { preset: null, serverId }, status: 200 });
		expect((await call("GET", cookie, "")).json).toEqual(before.json);
	});

	test("refuses a server that is not listed, a wrong preset and a guest", async () => {
		const cookie = await signIn();
		const { serverId } = await createSimServer(app);
		const path = `/servers/${serverId}`;
		const gone = `/servers/${new mongoose.Types.ObjectId()}`;
		const statusOf = async (
			who: string | null,
			where: string,
			preset: unknown
		) => (await call("PUT", who, where, { preset })).status;
		expect(await statusOf(cookie, gone, 1)).toBe(404);
		// A preset the player does not have (#2024), and a number that is none.
		expect(await statusOf(cookie, path, 8)).toBe(404);
		expect(await statusOf(cookie, path, 100_000)).toBe(400);
		expect(await statusOf(cookie, path, "1")).toBe(400);
		expect(await statusOf(null, path, 1)).toBe(401);
		await GameServerModel.updateOne(
			{ _id: serverId },
			{ $set: { enabled: false } }
		);
		expect(await statusOf(cookie, path, 1)).toBe(404);
		// A server that is gone can still be taken off the list.
		expect(await statusOf(cookie, gone, null)).toBe(200);
	});
});
