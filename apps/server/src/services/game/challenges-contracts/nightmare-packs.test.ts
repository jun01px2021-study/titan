// Real Nightmare (#362): three Halloween packs made ahead of time, hidden until
// a week before 1 October 2027 and closed when the Halloween calendar ends.
import { expect, test } from "bun:test";

import {
	ChallengeModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	LawModuleModel,
	StoreItemModel,
} from "@hype/db";
import { activeHolidays, LawFilterSchema } from "@hype/game-contract";

import { ensureModeModules } from "../../challenges/mode-modules";
import {
	ensureSeasonPack,
	REAL_NIGHTMARE_1,
	REAL_NIGHTMARE_2,
	REAL_NIGHTMARE_3,
	SEASON_PACKS,
} from "../../challenges/season-pack";
import { opensSoon } from "../../challenges/season-preview";
import { holidayOf } from "../../challenges/theme-goals";
import { setupSuite } from "./challenges-contracts.fixtures";

setupSuite();

const PARTS = [REAL_NIGHTMARE_1, REAL_NIGHTMARE_2, REAL_NIGHTMARE_3];
const BEFORE = new Date("2026-12-25T00:00:00Z");
const DAY = 86_400_000;

/** The law rows the job makes, the two older codes and the reward items. */
async function seed() {
	await ensureModeModules();
	await LawModuleModel.insertMany(
		["collect_soul", "kill_bomb_carrier"].map((code) => ({ code }))
	);
	await StoreItemModel.insertMany(
		[2302, 2303, 2518].map((legacyId) => ({
			legacyId,
			name: `item ${legacyId}`,
		}))
	);
}

test("all three parts are in the list the job makes, on the Halloween days", () => {
	for (const part of PARTS) {
		expect(SEASON_PACKS).toContain(part);
		const start = part.unlockAt.getTime();
		const end = part.expiresAt?.getTime() ?? 0;
		expect(activeHolidays(new Date(start)).halloween).toBe(true);
		expect(activeHolidays(new Date(start - 1)).halloween).toBe(false);
		expect(activeHolidays(new Date(end - 1)).halloween).toBe(true);
		expect(activeHolidays(new Date(end)).halloween).toBe(false);
	}
});

test("each part is made once with three challenges and its rewards", async () => {
	await seed();
	for (const part of PARTS) {
		// biome-ignore lint/performance/noAwaitInLoops: packs are put in place one at a time
		expect(await ensureSeasonPack(part, BEFORE)).toMatchObject({
			created: true,
		});
		expect(await ensureSeasonPack(part, BEFORE)).toMatchObject({
			reason: "exists",
		});
		const set = await ChallengeSetModel.findOne({ seasonKey: part.key }).lean();
		expect(set).toMatchObject({
			enabled: true,
			expiresAt: part.expiresAt,
			unlockAt: part.unlockAt,
		});
		expect(await ChallengeModel.countDocuments({ setId: set?._id })).toBe(3);
		expect(
			await ChallengeSetRewardModel.countDocuments({ setId: set?._id })
		).toBe(3);
	}
});

test("hidden until a week before it opens", () => {
	const start = REAL_NIGHTMARE_1.unlockAt;
	const set = { seasonKey: REAL_NIGHTMARE_1.key, unlockAt: start };
	expect(opensSoon(set, new Date(start.getTime() - 8 * DAY))).toBe(false);
	expect(opensSoon(set, new Date(start.getTime() - 6 * DAY))).toBe(true);
});

test("the pumpkin bomb counts in MvM only", () => {
	const guard = REAL_NIGHTMARE_1.challenges.find(
		(c) => c.module === "kill_bomb_carrier"
	);
	expect(LawFilterSchema.parse(guard?.filter).gamemodes).toEqual({
		any: ["*mvm*"],
	});
});

test("gargoyles and tombstones are Halloween goals", () => {
	expect(holidayOf("collect_gargoyle", { v: 1 })).toBe("halloween");
	expect(holidayOf("collect_tombstone", { v: 1 })).toBe("halloween");
});
