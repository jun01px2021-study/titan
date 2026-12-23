// #482: the daily contracts become the Christmas season's festive contracts
// (the ones whose turn-ins earn Santa Hat 2026), tagged by the
// `contracts-ensure-season-tag` job only while no contract carries the
// season, against the local replica set (throwaway database).
import {
	afterAll,
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { CHRISTMAS_2026 } from "@hype/contracts/flair-catalog";
import { ContractModel, mongoose } from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { ensureSeasonContracts } from "./season-contracts";

setDefaultTimeout(60_000);

const DURING = new Date(Date.UTC(2026, 11, 20, 12));
const SEASON = CHRISTMAS_2026.id;

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

/** One contract of each sort the job must tell apart. */
async function board() {
	await ContractModel.insertMany([
		{ expireSeconds: 86_400, name: "Quick Feet" },
		{ expireSeconds: 43_200, name: "Tutorial Level" },
		{ expireSeconds: 604_800, name: "Iron Wall" },
		{ enabled: false, expireSeconds: 86_400, name: "Retired" },
		{ expireSeconds: 86_400, kind: "player", name: "Player job" },
		{ expireSeconds: 86_400, name: "Pool job", origin: "pool" },
		{ expireSeconds: 86_400, name: "Theme job", origin: "theme" },
		{ expireSeconds: 86_400, name: "Pumpkin Run", season: "halloween-2026" },
	]);
}

const seasonOf = async (name: string) =>
	(await ContractModel.findOne({ name }, { season: 1 }).lean())?.season ?? null;

const tagged = async () =>
	(await ContractModel.find({ season: SEASON }, { name: 1 }).lean())
		.map((c) => c.name)
		.sort();

test("tags the enabled staff contracts whose offer lasts a day or less", async () => {
	await board();
	expect(await ensureSeasonContracts(CHRISTMAS_2026, DURING)).toEqual({
		season: SEASON,
		tagged: 2,
	});
	expect(await tagged()).toEqual(["Quick Feet", "Tutorial Level"]);
	// Weekly, disabled and player contracts stay out; another season stays.
	expect(await seasonOf("Iron Wall")).toBeNull();
	expect(await seasonOf("Retired")).toBeNull();
	expect(await seasonOf("Player job")).toBeNull();
	// The job pool never counts for the season's Flair by accident (#853).
	expect(await seasonOf("Pool job")).toBeNull();
	expect(await seasonOf("Theme job")).toBeNull();
	expect(await seasonOf("Pumpkin Run")).toBe("halloween-2026");
});

test("a second run is a no-op, so staff edits in the contract editor stay", async () => {
	await board();
	await ensureSeasonContracts(CHRISTMAS_2026, DURING);
	// Staff take one out of the season and put a weekly one in.
	await ContractModel.updateOne(
		{ name: "Quick Feet" },
		{ $unset: { season: 1 } }
	);
	await ContractModel.updateOne(
		{ name: "Iron Wall" },
		{ $set: { season: SEASON } }
	);
	await ContractModel.create({ expireSeconds: 86_400, name: "New Daily" });
	expect(await ensureSeasonContracts(CHRISTMAS_2026, DURING)).toEqual({
		reason: "exists",
		season: SEASON,
		tagged: 0,
	});
	expect(await tagged()).toEqual(["Iron Wall", "Tutorial Level"]);
});

test("tags nothing once the season is over", async () => {
	await board();
	expect(
		await ensureSeasonContracts(CHRISTMAS_2026, new Date(CHRISTMAS_2026.until))
	).toEqual({ reason: "ended", season: SEASON, tagged: 0 });
	expect(await tagged()).toEqual([]);
});

test("says so when there is no daily contract to tag", async () => {
	await ContractModel.create({ expireSeconds: 604_800, name: "Iron Wall" });
	expect(await ensureSeasonContracts(CHRISTMAS_2026, DURING)).toEqual({
		reason: "none",
		season: SEASON,
		tagged: 0,
	});
});
