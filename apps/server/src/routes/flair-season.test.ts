// Season items over HTTP (GET /api/flair/mine): an item of a season the
// player does not own is listed only while the season runs. Outside it, the
// answer carries no festive word at all; an owned one is listed either way.
// The counters are gone (#1628): progress shows on the campaign contract. The
// rule is listFlair (@hype/contracts/flair-listing), shared with the web
// pickers.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setSystemTime,
	test,
} from "bun:test";
import type { FlairMine } from "@hype/contracts/flair";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

process.env.DATABASE_URL =
	process.env.FLAIR_SEASON_TEST_DATABASE_URL ?? SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";
process.env.CLIENT_IP_HEADER = "x-real-ip";

const { CHRISTMAS_2026 } = await import("@hype/contracts/flair-catalog");
const { FlairUnlockModel, mongoose, ProfileModel, SessionModel, UserModel } =
	await import("@hype/db");
const { createApp } = await import("../app");
const { auth } = await import("../services");
const { ENV } = await import("../env.server");
const { makeUser, mintSession } = await import("../authz/personas");
const { sessionCookie } = await import("../testing/session-users");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const env = { auth, origin: ORIGIN, secret: ENV.BETTER_AUTH_SECRET };
const SANTA = "hat-santa-2026";
const BEFORE = new Date(CHRISTMAS_2026.from - 1);
const DURING = new Date(Date.UTC(2026, 11, 20, 12));
const AFTER = new Date(CHRISTMAS_2026.until);
const FESTIVE_WORDS = /festive|santa hat/i;
let ip = 0;

/** Signed in at the last date, so the session lasts through all of them. */
async function signedIn(label: string, owned: string[] = []) {
	setSystemTime(AFTER);
	const user = await makeUser(env, "user", label);
	for (const itemId of owned) {
		// biome-ignore lint/performance/noAwaitInLoops: one seed row
		await FlairUnlockModel.create({ itemId, steamId: user.steamId });
	}
	return sessionCookie(await mintSession(env, user.id), env.secret);
}

/** What the player's flair answers at `now`. */
async function mine(
	cookie: string,
	now: Date
): Promise<{ body: FlairMine; text: string }> {
	setSystemTime(now);
	ip += 1;
	const res = await app.request("/api/flair/mine", {
		headers: {
			cookie,
			origin: ORIGIN,
			"x-real-ip": `10.46.0.${ip % 250}`,
		},
	});
	expect(res.status).toBe(200);
	const text = await res.text();
	return { body: JSON.parse(text) as FlairMine, text };
}

const listed = (body: FlairMine) => body.items.map((i) => i.id);

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all(
		[UserModel, SessionModel, ProfileModel, FlairUnlockModel].map((m) =>
			m.init()
		)
	);
}, 60_000);

afterAll(async () => {
	setSystemTime();
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("GET /api/flair/mine lists a season item only while it can be earned", () => {
	test("before and after the season: not listed, no festive word", async () => {
		const cookie = await signedIn("season-closed");
		for (const now of [BEFORE, AFTER]) {
			// biome-ignore lint/performance/noAwaitInLoops: one date at a time
			const { body, text } = await mine(cookie, now);
			expect(listed(body)).not.toContain(SANTA);
			expect(body.items.some((i) => i.season !== null)).toBe(false);
			expect(text).not.toMatch(FESTIVE_WORDS);
		}
	});

	test("while the season runs: listed, with no counter of its own", async () => {
		const { body } = await mine(await signedIn("season-open"), DURING);
		const santa = body.items.find((i) => i.id === SANTA);
		expect(santa).toMatchObject({
			kind: "hat",
			priceCents: null,
			source: { kind: "season", label: "Christmas 2026" },
		});
		expect(santa?.season).toEqual({
			from: CHRISTMAS_2026.from,
			id: CHRISTMAS_2026.id,
			label: "Christmas 2026",
			until: CHRISTMAS_2026.until,
		});
		expect(body.owned).not.toContain(SANTA);
		expect(body).not.toHaveProperty("seasonProgress");
	});

	test("owned: listed and owned before, during and after the season", async () => {
		const cookie = await signedIn("season-owner", [SANTA]);
		for (const now of [BEFORE, DURING, AFTER]) {
			// biome-ignore lint/performance/noAwaitInLoops: one date at a time
			const { body } = await mine(cookie, now);
			expect(listed(body)).toContain(SANTA);
			expect(body.owned).toContain(SANTA);
		}
	});
});
