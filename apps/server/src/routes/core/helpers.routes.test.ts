// HTTP checks of /api/core/helpers (#178): signed in only, validation, the
// overview a thanks answers with, and that a repeat changes nothing. The rules
// themselves are in services/helpers/helpers.test.ts.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac, randomUUID } from "node:crypto";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const {
	GamePlaytimeDayModel,
	HelperThanksModel,
	IdempotencyRecordModel,
	mongoose,
	NotificationModel,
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
	const steamId = String(76_561_198_411_000_000n + BigInt(seq));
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

const call = (
	method: string,
	path: string,
	user: TestUser | null,
	body?: unknown
) => {
	const headers: Record<string, string> = {
		...(user ? { cookie: user.cookie } : {}),
		origin: ORIGIN,
	};
	if (method !== "GET") {
		headers["idempotency-key"] = randomUUID();
	}
	if (body !== undefined) {
		headers["content-type"] = "application/json";
	}
	return app.request(path, {
		body: body === undefined ? undefined : JSON.stringify(body),
		headers,
		method,
	});
};

interface OverviewBody {
	mine: { count: number; level: number };
	newcomer: { can: boolean; left: number; reason: string | null };
	thanks: { player: { steamId: string } }[];
}
const PATH = "/api/core/helpers";
const errorOf = async (res: Response) => {
	const { error } = (await res.json()) as { error: { code: string } };
	return [res.status, error.code];
};

let helper: TestUser;
let newcomer: TestUser;

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all(
		[
			UserModel,
			ProfileModel,
			IdempotencyRecordModel,
			HelperThanksModel,
			NotificationModel,
		].map((m) => m.init())
	);
	helper = await makeUser("user");
	newcomer = await makeUser("user");
	await GamePlaytimeDayModel.create({
		day: new Date().toISOString().slice(0, 10),
		expiresAt: new Date(Date.now() + 86_400_000),
		red: 7200,
		steamId: newcomer.steamId,
		total: 7200,
	});
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("/api/core/helpers", () => {
	test("needs a sign-in and a SteamID", async () => {
		const body = { steamId: helper.steamId };
		expect((await call("GET", PATH, null)).status).toBe(401);
		expect((await call("POST", PATH, null, body)).status).toBe(401);
		const bad = await call("POST", PATH, newcomer, { steamId: "somebody" });
		expect(bad.status).toBe(400);
		expect(await HelperThanksModel.countDocuments()).toBe(0);
	});

	test("a newcomer thanks a helper, and a repeat changes nothing", async () => {
		const body = { steamId: helper.steamId };
		for (const _ of ["first", "again"]) {
			// biome-ignore lint/performance/noAwaitInLoops: the second has to come after the first
			const res = await call("POST", PATH, newcomer, body);
			expect(res.status).toBe(200);
			const overview = (await res.json()) as OverviewBody;
			expect(overview.newcomer).toEqual({ can: true, left: 9, reason: null });
			expect(overview.thanks.map(({ player }) => player.steamId)).toEqual([
				helper.steamId,
			]);
		}
		const mine = await call("GET", PATH, helper);
		expect(((await mine.json()) as OverviewBody).mine).toEqual({
			count: 1,
			level: 1,
		});
		expect(
			await NotificationModel.countDocuments({ recipientId: helper.id })
		).toBe(1);
	});

	test("says why a thanks is refused", async () => {
		const post = async (user: TestUser, steamId: string) =>
			errorOf(await call("POST", PATH, user, { steamId }));
		expect(await post(newcomer, newcomer.steamId)).toEqual([
			400,
			"SELF_THANKS",
		]);
		expect(await post(helper, newcomer.steamId)).toEqual([409, "THANKED_YOU"]);
		const third = await makeUser("user");
		expect(await post(helper, third.steamId)).toEqual([403, "NOT_A_NEWCOMER"]);
	});
});
