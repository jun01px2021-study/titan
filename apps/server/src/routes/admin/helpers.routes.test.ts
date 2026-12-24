// HTTP checks of the staff list of helpers (/api/admin/helpers, #178): role
// gates, the list and who thanked a player. What is listed is tested in
// services/helpers/helpers.test.ts.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const {
	HelperThanksModel,
	IdempotencyRecordModel,
	mongoose,
	ProfileModel,
	UserModel,
} = await import("@hype/db");
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

interface TestUser {
	cookie: string;
	id: string;
	steamId: string;
}

let seq = 0;
async function makeUser(role: string): Promise<TestUser> {
	seq += 1;
	const steamId = String(76_561_198_412_000_000n + BigInt(seq));
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `${role}-${seq}`,
			role,
		},
		{ method: "admin" }
	);
	await UserModel.updateOne({ _id: user.id }, { $set: { steamId } });
	await ProfileModel.create({
		name: `${role}-${seq}`,
		steamId,
		userId: user.id,
	});
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
		id: user.id,
		steamId,
	};
}

const read = (path: string, user: TestUser) =>
	app.request(path, {
		headers: { cookie: user.cookie, origin: ORIGIN },
	});

let mod: TestUser;
let member: TestUser;

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all(
		[UserModel, ProfileModel, IdempotencyRecordModel, HelperThanksModel].map(
			(m) => m.init()
		)
	);
	mod = await makeUser("mod");
	member = await makeUser("user");
	await HelperThanksModel.create({
		helperId: member.id,
		newcomerId: mod.id,
		pair: [mod.id, member.id].sort().join(":"),
	});
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("/api/admin/helpers", () => {
	test("moderators read it, a member does not", async () => {
		const one = `/api/admin/helpers/${member.id}`;
		expect((await read("/api/admin/helpers", member)).status).toBe(403);
		expect((await read(one, member)).status).toBe(403);
		const list = await read("/api/admin/helpers", mod);
		expect(list.status).toBe(200);
		expect(await list.json()).toEqual({ items: [], minLevel: 4 });
		const thankers = await read(one, mod);
		expect(thankers.status).toBe(200);
		expect(await thankers.json()).toMatchObject({
			items: [{ banned: false, user: { id: mod.id, steamId: mod.steamId } }],
		});
	});

	test("refuses what is not a player id", async () => {
		expect((await read("/api/admin/helpers/somebody", mod)).status).toBe(400);
	});
});
