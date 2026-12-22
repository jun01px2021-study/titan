// XP earned in game, from a real game event to the title races: the reward
// kernel writes the day row the races rank by. No row is made by hand here, so
// a writer that stops filling `gameXp` fails these tests.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { ProfileModel, StoreItemModel, XpDayModel } from "@hype/db";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer, type SimServer } from "../game/testing/sim";

const A = "76561198000004321";
const B = "76561198000000001";
/** 20 XP of kills: far inside the plausibility cap of one session. */
const KILLS_MILLI = 20_000;
const PACK_XP = 250;

let app: App;
let items: typeof import("../inventory/testing");
let use: typeof import("../inventory/use");
let periods: typeof import("./periods");
let scores: typeof import("./scores");

beforeAll(async () => {
	app = await setupGameTests(["XpDay"]);
	items = await import("../inventory/testing");
	use = await import("../inventory/use");
	periods = await import("./periods");
	scores = await import("./scores");
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/** Connect and flush so the players have a profile, from Singapore. */
async function joined(sim: SimServer, ...steamIds: string[]) {
	for (const id of steamIds) {
		sim.connect(id);
	}
	await sim.flush();
	await ProfileModel.updateMany(
		{ steamId: { $in: steamIds } },
		{ $set: { country: "SG" } }
	);
}

async function earnInGame(sim: SimServer, steamId: string) {
	sim.counter(steamId, "xp:kill", KILLS_MILLI);
	sim.flushCounters(steamId);
	await sim.flush();
	await sim.drain();
}

async function profileOf(steamId: string) {
	const profile = await ProfileModel.findOne({ steamId }).lean();
	if (!profile) {
		throw new Error(`no profile for ${steamId}`);
	}
	return profile;
}

async function applyExpPack(steamId: string) {
	const { userId } = await profileOf(steamId);
	const pack = await StoreItemModel.create({
		function: `Item_EXPPack${PACK_XP}`,
		name: `EXP pack for ${steamId}`,
		quality: "Common",
		type: "Miscellaneous",
	});
	const owner = { steamId, userId };
	const [id] = await items.grantItems(owner, pack._id);
	await use.applyItem(owner, String(id));
}

/** The player's only day row. */
async function dayRowOf(steamId: string) {
	const rows = await XpDayModel.find({ steamId }).lean();
	const [row] = rows;
	if (!row || rows.length > 1) {
		throw new Error(`${rows.length} day rows for ${steamId}, expected 1`);
	}
	return row;
}

/** Both XP races of the day and its week, as [SteamID, XP] rows. */
async function racesOf(day: string) {
	const monday = periods.weekStartKey(periods.dayStart(day));
	const daily = await scores.dailyScores("fast-learner", day);
	const sea = (await scores.regionScores(monday)).get("sea") ?? [];
	return {
		fastLearner: daily.map((r) => [r.steamId, r.value]),
		sea: sea.map((r) => [r.steamId, r.value]),
	};
}

describe("XP earned in game reaches the title races", () => {
	test("a game event fills gameXp with the same XP, and both races list the player", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		await earnInGame(sim, A);

		const { score } = await profileOf(A);
		expect(score).toBeGreaterThan(0);
		const row = await dayRowOf(A);
		expect([row.xp, row.gameXp]).toEqual([score, score]);
		expect(await racesOf(row.date)).toEqual({
			fastLearner: [[A, score]],
			sea: [[A, score]],
		});
	});

	test("an EXP pack adds to the day's XP but moves nobody in a race", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A, B);
		await earnInGame(sim, A);
		const earned = (await profileOf(A)).score;
		await applyExpPack(A);
		await applyExpPack(B);

		const played = await dayRowOf(A);
		expect([played.xp, played.gameXp]).toEqual([earned + PACK_XP, earned]);
		const bought = await dayRowOf(B);
		expect([bought.xp, bought.gameXp]).toEqual([PACK_XP, 0]);
		// B only used a pack: in no race.
		expect(await racesOf(played.date)).toEqual({
			fastLearner: [[A, earned]],
			sea: [[A, earned]],
		});
	});
});
