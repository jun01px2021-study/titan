// GET /api/medals/players/:steamId (#769): anyone's medals for the profile's
// Medals card. Signed out works and is cached publicly; the donor total is
// its tier only and the join date its day; nothing of the account (ids,
// email, amounts) is in the answer; a private profile answers only its owner.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

process.env.DATABASE_URL =
	process.env.MEDALS_PLAYERS_TEST_DATABASE_URL ?? SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";
process.env.CLIENT_IP_HEADER = "x-real-ip";

const { LEGACY_BADGE_TITAN2 } = await import("@hype/contracts/flair-catalog");
const { playerMedalsSchema } = await import("@hype/contracts/medal-progress");
const {
	DonationModel,
	LegacyVeteranModel,
	mongoose,
	ProfileModel,
	SessionModel,
	UserModel,
} = await import("@hype/db");
const { createApp } = await import("../app");
const { auth } = await import("../services");
const { ENV } = await import("../env.server");
const { makeUser, mintSession } = await import("../authz/personas");
const { sessionCookie } = await import("../testing/session-users");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const env = { auth, origin: ORIGIN, secret: ENV.BETTER_AUTH_SECRET };
let ip = 0;

function get(path: string, cookie?: string) {
	ip += 1;
	return app.request(path, {
		headers: {
			...(cookie ? { cookie } : {}),
			origin: ORIGIN,
			"x-real-ip": `10.46.0.${ip % 250}`,
		},
	});
}

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all(
		[
			UserModel,
			SessionModel,
			ProfileModel,
			DonationModel,
			LegacyVeteranModel,
		].map((m) => m.init())
	);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("GET /api/medals/players/:steamId", () => {
	test("signed out: the medals, cached publicly, with the donor total as its tier", async () => {
		const player = await makeUser(env, "user", "medals-public");
		const userId = new mongoose.Types.ObjectId(player.id);
		await DonationModel.create({
			amountCents: 3150,
			currency: "USD",
			date: new Date("2026-03-01T00:00:00.000Z"),
			months: 1,
			type: "plus",
			userId,
		});
		await LegacyVeteranModel.create({
			joinedAt: new Date("2019-04-02T10:20:30.000Z"),
			legacyId: 4601,
			steamId: player.steamId,
		});

		const res = await get(`/api/medals/players/${player.steamId}`);
		expect(res.status).toBe(200);
		expect(res.headers.get("cache-control")).toContain("public");
		const text = await res.text();
		const body = playerMedalsSchema.parse(JSON.parse(text));
		// $31.50 given shows as the $25 tier, never the amount.
		expect(body.progress.donatedCents).toBe(2500);
		expect(body.flair).toEqual({
			badgeYear: 2019,
			owned: [LEGACY_BADGE_TITAN2],
		});
		// The Titan 2 join day, no time.
		expect(body.progress.memberSince).toBe("2019-04-02T00:00:00.000Z");
		expect(Object.keys(body).sort()).toEqual(["flair", "progress"]);
		expect(text).not.toContain(player.id);
		expect(text).not.toContain("3150");
		expect(text).not.toContain("@");
	});

	test("a private profile answers its owner only, never cached publicly", async () => {
		const owner = await makeUser(env, "user", "medals-private");
		await ProfileModel.updateOne(
			{ steamId: owner.steamId },
			{ $set: { "settings.privateProfile": true } }
		);
		const path = `/api/medals/players/${owner.steamId}`;

		const stranger = await get(path);
		expect(stranger.status).toBe(403);

		const cookie = sessionCookie(await mintSession(env, owner.id), env.secret);
		const own = await get(path, cookie);
		expect(own.status).toBe(200);
		expect(own.headers.get("cache-control") ?? "").not.toContain("public");
		const body = playerMedalsSchema.parse(await own.json());
		expect(body.progress.donatedCents).toBe(0);
		expect(body.flair).toEqual({ badgeYear: null, owned: [] });
	});

	test("an unknown player is 404, a malformed id 400", async () => {
		expect((await get("/api/medals/players/76561190000000001")).status).toBe(
			404
		);
		expect((await get("/api/medals/players/not-a-steam-id")).status).toBe(400);
	});
});
