// The goal contracts of Slender Fortress (#1732): added once, offered on
// Slender maps only.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_quests-law?replicaSet=rs0 \
//      bun test src/services/game/quests-law/slender-goals.test.ts
import { beforeAll, beforeEach, expect, test } from "bun:test";

import { GameMissionDefModel, mongoose } from "@hype/db";

import { clearGameDb, setupGameTests } from "../testing/setup";
import { missionPool } from "./catalog";
import {
	SLENDER_GOALS,
	SLENDER_GOALS_ID,
	seedSlenderGoalsOnce,
} from "./slender-goals";

beforeAll(async () => {
	await setupGameTests();
}, 120_000);

const forgetMarker = () =>
	mongoose.connection
		.collection<{ _id: string }>("data_migrations")
		.deleteOne({ _id: SLENDER_GOALS_ID });

beforeEach(async () => {
	await clearGameDb();
	await forgetMarker();
});

const keysOn = async (categories: string, gamemode: string, map: string) =>
	(await missionPool({ categories, gamemode, map })).items
		.map((item) => item.key)
		.sort();

test("Slender maps get pages, escapes and surviving; other maps don't", async () => {
	expect(await seedSlenderGoalsOnce()).toEqual({
		changed: SLENDER_GOALS.length,
	});
	expect(
		await keysOn("Slender", "Slender Fortress", "slender_mansion_b3b")
	).toEqual(["slender-escape", "slender-pages", "slender-survive"]);
	expect(await keysOn("PvP", "x1000", "cp_orange_x3")).toEqual([]);
});

test("a second run changes nothing staff edited", async () => {
	await seedSlenderGoalsOnce();
	await GameMissionDefModel.updateOne(
		{ key: "slender-pages" },
		{ $set: { enabled: false } }
	);
	await GameMissionDefModel.deleteOne({ key: "slender-escape" });
	expect(await seedSlenderGoalsOnce()).toBeNull();
	expect(
		await keysOn("Slender", "Slender Fortress", "slender_mansion_b3b")
	).toEqual(["slender-survive"]);
});
