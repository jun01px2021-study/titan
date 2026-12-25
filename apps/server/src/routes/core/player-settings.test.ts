// The player settings of the account (/api/core/player-settings, issue #668):
// old stored choices read through the shared list, checked writes, who may use
// what, and the older settings routes staying in step, through the real app.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
	PLAYER_SETTING_DEFAULTS,
	type PlayerSettingsResponse,
} from "@hype/contracts/player-settings";
import { SITE_CHOICE_KEYS } from "@hype/contracts/site-choice-settings";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { mongoose, ProfileModel, SeasonBadgeModel, SessionModel, UserModel } =
	await import("@hype/db");
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const PATH = "/api/core/player-settings";

interface TestUser {
	cookie: string;
	id: string;
}

let seq = 0;
async function makeUser(
	profile: Record<string, unknown> = {},
	role?: string
): Promise<TestUser> {
	seq += 1;
	const steamId = String(76_561_198_310_000_000n + BigInt(seq));
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `pset-${seq}`,
			steamId,
		},
		{ method: "admin" }
	);
	if (role) {
		await UserModel.updateOne({ _id: user.id }, { $set: { role } });
	}
	await ProfileModel.create({
		name: `pset-${seq}`,
		steamId,
		userId: new mongoose.Types.ObjectId(user.id),
		...profile,
	});
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
		id: user.id,
	};
}

const call = (
	method: string,
	path: string,
	as: { cookie: string },
	body?: unknown
) =>
	app.request(path, {
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
		headers: {
			"content-type": "application/json",
			cookie: as.cookie,
			origin: ORIGIN,
		},
		method,
	});

async function read(as: TestUser): Promise<PlayerSettingsResponse> {
	const res = await call("GET", PATH, as);
	expect(res.status).toBe(200);
	return (await res.json()) as PlayerSettingsResponse;
}

async function errorOf(res: Response) {
	return (await res.json()) as {
		error: { code: string; details?: { keys?: string[] } };
	};
}

const profileOf = (as: TestUser) =>
	ProfileModel.findOne({ userId: as.id }).lean();

const plusUntil = () => new Date(Date.now() + 30 * 24 * 3600 * 1000);

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all([
		UserModel.init(),
		ProfileModel.init(),
		SessionModel.init(),
	]);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("GET /api/core/player-settings", () => {
	test("needs a signed-in player", async () => {
		expect((await app.request(PATH)).status).toBe(401);
	});

	test("a new player has every default and nothing saved", async () => {
		const view = await read(await makeUser());
		expect(view.values).toEqual({ ...PLAYER_SETTING_DEFAULTS });
		expect(view.saved).toEqual([]);
		expect(view.updatedAt).toEqual({});
		expect(view.lockedSettings).toContain("nameColor");
		expect(view.lockedOptions.chatPrefix).toEqual([
			21, 22, 23, 24, 25, 27, 28, 30, 31, 32,
		]);
	});

	test("choices stored before the list are read as they are", async () => {
		const user = await makeUser({
			customTitle: "Boss",
			gameSettings: { levelTiers: 7, snow: false, volume: 30 },
			nameColor: "#00ff7f",
			settings: {
				dark: 3,
				intensity: 400,
				inverseNavbar: true,
				privateInventory: true,
			},
			trailColor: "FF",
		});
		const view = await read(user);
		expect(view.values).toMatchObject({
			appearance: "lightsout",
			chatPrefix: 7,
			customTitle: "Boss",
			nameColor: "00FF7F",
			navbarIntensity: 400,
			navbarInverse: true,
			privateInventory: true,
			snow: false,
			trailColor: "0000FF",
			volume: 30,
		});
		expect(view.saved).toEqual(
			expect.arrayContaining(["appearance", "chatPrefix", "snow", "volume"])
		);
		expect(view.saved).not.toContain("globalChat");
	});

	test("a stored value outside the limits is pulled inside or falls back", async () => {
		const user = await makeUser();
		// Past the schema, as an old import would have left it.
		await ProfileModel.collection.updateOne(
			{ userId: new mongoose.Types.ObjectId(user.id) },
			{
				$set: {
					"gameSettings.missions": "yes",
					"gameSettings.reanimators": 9,
					"gameSettings.volume": 250,
					nameColor: "red",
				},
			}
		);
		const { values } = await read(user);
		expect(values.volume).toBe(100);
		expect(values.reanimators).toBe(PLAYER_SETTING_DEFAULTS.reanimators);
		expect(values.missions).toBe(true);
		expect(values.nameColor).toBe("");
	});

	test("the newest chat prefix counts, from the game or the old website", async () => {
		const older = new Date("2026-01-01T00:00:00Z");
		const newer = new Date("2026-02-01T00:00:00Z");
		const gameSettings = { chatPrefix: "-1", levelTiers: 4 };
		const fromSite = await makeUser({
			gameSettings,
			gameSettingsUpdatedAt: { chatPrefix: older, levelTiers: newer },
		});
		const fromGame = await makeUser({
			gameSettings,
			gameSettingsUpdatedAt: { chatPrefix: newer, levelTiers: older },
		});
		expect((await read(fromSite)).values.chatPrefix).toBe(4);
		const view = await read(fromGame);
		expect(view.values.chatPrefix).toBe(-1);
		expect(view.updatedAt.chatPrefix).toBe(newer.toISOString());
	});
});

describe("PATCH /api/core/player-settings", () => {
	test("needs a signed-in player", async () => {
		const res = await app.request(PATH, {
			body: JSON.stringify({ snow: false }),
			headers: { "content-type": "application/json", origin: ORIGIN },
			method: "PATCH",
		});
		expect(res.status).toBe(401);
	});

	test("Navy saves as appearance 5 and reads back as navy", async () => {
		const user = await makeUser();
		const res = await call("PATCH", PATH, user, { appearance: "navy" });
		expect(res.status).toBe(200);
		const view = (await res.json()) as PlayerSettingsResponse;
		expect(view.values.appearance).toBe("navy");
		expect((await profileOf(user))?.settings?.dark).toBe(5);
		expect((await read(user)).values.appearance).toBe("navy");
	});

	test("saves only the sent keys, stamps them and answers the new settings", async () => {
		const user = await makeUser({ gameSettings: { volume: 30 } });
		const t0 = Date.now();
		const res = await call("PATCH", PATH, user, {
			appearance: "light",
			mute: true,
			radioVolume: 40,
		});
		expect(res.status).toBe(200);
		const view = (await res.json()) as PlayerSettingsResponse;
		expect(view.values).toMatchObject({
			appearance: "light",
			mute: true,
			radioVolume: 40,
			volume: 30,
		});
		expect(view).toEqual(await read(user));
		const profile = await profileOf(user);
		expect(profile?.settings?.dark).toBe(2);
		expect(profile?.gameSettings).toMatchObject({
			installed: false,
			mute: true,
			radioVolume: 40,
			volume: 30,
		});
		const stamps = profile?.gameSettingsUpdatedAt as unknown as Record<
			string,
			Date | undefined
		>;
		expect(stamps.radioVolume?.getTime()).toBeGreaterThanOrEqual(t0);
		expect(stamps.volume).toBeUndefined();
	});

	test("a default the player picks on purpose counts as saved", async () => {
		const user = await makeUser();
		await call("PATCH", PATH, user, { snow: true });
		const view = await read(user);
		expect(view.values.snow).toBe(true);
		expect(view.saved).toEqual(["snow"]);
	});

	test("the choices that were in one browser save on the account, either way", async () => {
		const user = await makeUser();
		expect((await read(user)).saved).toEqual([]);
		for (const on of [true, false]) {
			const patch = Object.fromEntries(
				SITE_CHOICE_KEYS.map((key) => [key, on])
			);
			// biome-ignore lint/performance/noAwaitInLoops: sequential calls
			const res = await call("PATCH", PATH, user, patch);
			expect(res.status).toBe(200);
			const view = await read(user);
			expect(view.values).toMatchObject(patch);
			// Picking the default counts too: no browser's old choice may win then.
			expect(view.saved.toSorted()).toEqual(SITE_CHOICE_KEYS.toSorted());
			expect((await profileOf(user))?.settings).toMatchObject(patch);
		}
	});

	test("the choices that were in one browser take only on and off", async () => {
		const user = await makeUser();
		for (const key of SITE_CHOICE_KEYS) {
			for (const value of ["on", 1, null]) {
				// biome-ignore lint/performance/noAwaitInLoops: sequential calls
				const res = await call("PATCH", PATH, user, { [key]: value });
				expect([key, value, res.status]).toEqual([key, value, 400]);
			}
		}
		expect((await read(user)).saved).toEqual([]);
	});

	test("unknown keys, values outside the limits and an empty body are 400 and save nothing", async () => {
		const user = await makeUser();
		const bodies = [
			{},
			{ installed: true },
			{ snow: false, unknownKey: 1 },
			{ snow: false, volume: 101 },
			{ levelHudX: 101 },
			{ levelHudX: 3, levelHudY: -1 },
			{ levelHudY: 0.03 },
			{ snow: false, volume: 33.5 },
			{ radioVolume: 0 },
			{ snow: "false" },
			{ chatPrefix: 33 },
			{ appearance: "pink" },
			{ launchOptions: "x".repeat(513) },
			{ launchOptions: "-novid\n-console" },
		];
		for (const body of bodies) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential calls
			const res = await call("PATCH", PATH, user, body);
			expect([body, res.status]).toEqual([body, 400]);
		}
		expect((await read(user)).saved).toEqual([]);
	});

	test("an earned chat prefix needs what it shows (#814)", async () => {
		const none = await makeUser();
		const res = await call("PATCH", PATH, none, { chatPrefix: 31 });
		expect(res.status).toBe(403);
		const title = await call("PATCH", PATH, none, { chatPrefix: 32 });
		expect(title.status).toBe(403);
		const badged = await makeUser();
		await SeasonBadgeModel.create({
			kind: "top10",
			label: "Season 1 top 10",
			season: 1,
			steamId: (await profileOf(badged))?.steamId,
			userId: badged.id,
		});
		expect((await read(badged)).lockedOptions.chatPrefix).toEqual([
			21, 22, 23, 24, 25, 27, 28, 30, 32,
		]);
		const saved = await call("PATCH", PATH, badged, { chatPrefix: 31 });
		expect(saved.status).toBe(200);
		expect((await read(badged)).values.chatPrefix).toBe(31);
	});

	test("a saved Rebirth prefix reads as the level, and is no choice any more (#1916)", async () => {
		const reborn = await makeUser({
			gameSettings: { chatPrefix: "29", levelTiers: 29 },
			rebirth: { at: new Date(), count: 2, spentXp: 0 },
		});
		expect((await read(reborn)).values.chatPrefix).toBe(
			PLAYER_SETTING_DEFAULTS.chatPrefix
		);
		const res = await call("PATCH", PATH, reborn, { chatPrefix: 29 });
		expect(res.status).toBe(400);
	});

	test("Titan+ settings need Titan+, and one locked key saves nothing", async () => {
		const free = await makeUser({ plusUntil: new Date(Date.now() - 1000) });
		const res = await call("PATCH", PATH, free, {
			nameColor: "#ff0000",
			snow: false,
		});
		expect(res.status).toBe(403);
		expect((await errorOf(res)).error).toMatchObject({
			code: "SETTING_LOCKED",
			details: { keys: ["nameColor"] },
		});
		expect((await read(free)).saved).toEqual([]);

		const plus = await makeUser({ plusUntil: plusUntil() });
		const ok = await call("PATCH", PATH, plus, {
			nameColor: "#ff0000",
			trailType: 2,
		});
		expect(ok.status).toBe(200);
		const view = (await ok.json()) as PlayerSettingsResponse;
		// Titan+ unlocks every Titan+ setting; the staff-only badge rows (#1242)
		// stay locked for a player who is not staff.
		expect(view.lockedSettings).toEqual(["hideAdminLevel", "undercover"]);
		expect(view.values.nameColor).toBe("FF0000");
		const profile = await profileOf(plus);
		expect(profile?.nameColor).toBe("FF0000");
		expect(profile?.plusUpdatedAt?.nameColor).toBeInstanceOf(Date);
	});

	test("only the target HUD colour takes an opacity (RRGGBBAA)", async () => {
		const plus = await makeUser({ plusUntil: plusUntil() });
		const ok = await call("PATCH", PATH, plus, { targetHudColor: "#ff880080" });
		expect(ok.status).toBe(200);
		const view = (await ok.json()) as PlayerSettingsResponse;
		expect(view.values.targetHudColor).toBe("FF880080");
		const profile = await profileOf(plus);
		expect(profile?.gameSettings?.targetHudColor).toBe("FF880080");

		for (const body of [
			{ trailColor: "FF880080" },
			{ targetHudColor: "FF88008" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential calls
			const res = await call("PATCH", PATH, plus, body);
			expect([body, res.status]).toEqual([body, 400]);
		}
	});

	test("chat prefixes need Titan+ or the staff role they show", async () => {
		const free = await makeUser();
		const plus = await makeUser({ plusUntil: plusUntil() });
		const admin = await makeUser({}, "admin");
		const statusOf = async (user: TestUser, chatPrefix: number) =>
			(await call("PATCH", PATH, user, { chatPrefix })).status;
		expect(await statusOf(free, 21)).toBe(403);
		expect(await statusOf(free, 20)).toBe(200);
		expect(await statusOf(plus, 21)).toBe(200);
		expect(await statusOf(plus, 22)).toBe(403);
		expect(await statusOf(admin, 21)).toBe(200);
		expect(await statusOf(admin, 24)).toBe(200);
		expect(await statusOf(admin, 25)).toBe(403);
		const profile = await profileOf(admin);
		expect(profile?.gameSettings?.chatPrefix).toBe("24");
		expect(profile?.gameSettings?.levelTiers).toBe(24);
	});

	test("launcher settings are absent until chosen, then follow the account", async () => {
		const user = await makeUser();
		expect((await profileOf(user))?.launcherSettings ?? null).toBeNull();
		const res = await call("PATCH", PATH, user, {
			autoUpdateContent: false,
			launchOptions: "  -novid -high ",
		});
		expect(res.status).toBe(200);
		const view = await read(user);
		expect(view.values.autoUpdateContent).toBe(false);
		expect(view.values.launchOptions).toBe("-novid -high");
		expect([...view.saved].sort()).toEqual([
			"autoUpdateContent",
			"launchOptions",
		]);
		await call("PATCH", PATH, user, { launchOptions: "" });
		const cleared = await read(user);
		expect(cleared.values.launchOptions).toBe("");
		expect(cleared.saved).toContain("launchOptions");
	});
});

describe("the older settings routes", () => {
	test("save to the same place, with the same rules", async () => {
		const user = await makeUser();
		const game = await call("PATCH", "/api/core/settings/game", user, {
			levelTiers: 3,
			volume: 60,
		});
		expect(game.status).toBe(200);
		expect(
			(
				await call("PATCH", "/api/core/settings/game", user, {
					levelTiers: 21,
				})
			).status
		).toBe(403);
		expect(
			(
				await call("PATCH", "/api/core/settings/customization", user, {
					dark: 1,
				})
			).status
		).toBe(200);
		expect(
			(
				await call("PATCH", "/api/core/settings/privacy", user, {
					privateProfile: true,
				})
			).status
		).toBe(200);
		const view = await read(user);
		expect(view.values).toMatchObject({
			appearance: "dark",
			chatPrefix: 3,
			privateProfile: true,
			volume: 60,
		});
		expect(Object.keys(view.updatedAt).sort()).toEqual([
			"appearance",
			"chatPrefix",
			"privateProfile",
			"volume",
		]);
	});
});
