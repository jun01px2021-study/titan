// Kills with a Strange weapon of a TF2 loadout (#1886).
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/game/maps/loadout-kills.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type { MapKillRow } from "@hype/game-contract";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { mongoose, ProfileModel, Tf2LoadoutKillsModel } = await import(
	"@hype/db"
);
const { withTransaction } = await import("@hype/db/lib/tx");
const { countLoadoutKills } = await import("./loadout-kills");

const ANN = "76561198358200001";
const BOB = "76561198358200002";
const ROCKET_LAUNCHER = 205;
const SHOVEL = 196;

const at = (steamId: string, team: 2 | 3) => ({
	class: 3,
	steamId,
	team,
	x: 0,
	y: 0,
});

/** `killer` kills `victim`, with a Strange loadout weapon when one is named. */
const kill = (killer: string | null, victim: string, strangeWeapon?: number) =>
	({
		assister: null,
		killer: killer ? at(killer, 2) : null,
		...(strangeWeapon !== undefined && { strangeWeapon }),
		victim: at(victim, 3),
	}) as MapKillRow;

async function player(steamId: string) {
	const userId = new mongoose.Types.ObjectId();
	await ProfileModel.create({ name: steamId.slice(-5), steamId, userId });
	return userId;
}

const count = (rows: MapKillRow[]) =>
	withTransaction((session) => countLoadoutKills(rows, session));

const all = async () =>
	(await Tf2LoadoutKillsModel.find().sort({ defindex: 1 }).lean()).map(
		({ defindex, kills, userId }) => ({
			defindex,
			kills,
			userId: String(userId),
		})
	);

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
}, 60_000);
beforeEach(async () => {
	await clearTestDatabase();
});
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("kills with Strange loadout weapons", () => {
	test("add up per player and weapon", async () => {
		const ann = String(await player(ANN));
		await player(BOB);
		expect(
			await count([
				kill(ANN, BOB, ROCKET_LAUNCHER),
				kill(ANN, BOB, ROCKET_LAUNCHER),
				kill(ANN, BOB, SHOVEL),
				kill(ANN, BOB),
			])
		).toBe(2);
		expect(await count([kill(ANN, BOB, ROCKET_LAUNCHER)])).toBe(1);
		expect(await all()).toEqual([
			{ defindex: SHOVEL, kills: 1, userId: ann },
			{ defindex: ROCKET_LAUNCHER, kills: 3, userId: ann },
		]);
	});

	test("no count for a suicide, a death without a killer or a player without an account", async () => {
		await player(BOB);
		expect(
			await count([
				kill(BOB, BOB, ROCKET_LAUNCHER),
				kill(null, BOB, ROCKET_LAUNCHER),
				kill(ANN, BOB, ROCKET_LAUNCHER),
			])
		).toBe(0);
		expect(await all()).toEqual([]);
	});
});
