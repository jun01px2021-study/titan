// The April Fools pack (#386): made once, live on the days the game servers
// play April Fools and on no other.
import { expect, test } from "bun:test";
import {
	ChallengeModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	LawModuleModel,
	StoreItemModel,
} from "@hype/db";
import { activeHolidays } from "@hype/game-contract";

import {
	APRIL_FOOLS_2027,
	ensureSeasonPack,
	SEASON_PACKS,
} from "../../challenges/season-pack";
import {
	DEFLATOR_ID,
	DUD_NUKE_ID,
	PARTY_POPPER_ID,
} from "../../inventory/released-items";
import { setupSuite } from "./challenges-contracts.fixtures";

setupSuite();

const { challenges, expiresAt, key, rewards = [], unlockAt } = APRIL_FOOLS_2027;

async function seedCatalog() {
	const codes = [...new Set(challenges.map((c) => c.module))];
	await LawModuleModel.insertMany(codes.map((code) => ({ code })));
	await StoreItemModel.insertMany(
		rewards.map(({ itemLegacyId }) => ({
			legacyId: itemLegacyId,
			name: `item ${itemLegacyId}`,
		}))
	);
}

test("live on the April Fools days of the game servers only", () => {
	const fools = (at: Date | null, ms = 0) =>
		activeHolidays(new Date((at?.getTime() ?? 0) + ms)).aprilFools;
	expect(fools(unlockAt, -1)).toBe(false);
	expect(fools(unlockAt)).toBe(true);
	expect(fools(expiresAt, -1)).toBe(true);
	expect(fools(expiresAt)).toBe(false);
});

test("the bonus is the items its text names", () => {
	expect(rewards.map((r) => r.itemLegacyId)).toEqual([
		DUD_NUKE_ID,
		DEFLATOR_ID,
		PARTY_POPPER_ID,
		2302,
		2303,
	]);
});

test("made once with its dates, contracts and rewards", async () => {
	expect(SEASON_PACKS).toContain(APRIL_FOOLS_2027);
	await seedCatalog();
	const before = new Date("2027-01-10T00:00:00Z");
	expect(await ensureSeasonPack(APRIL_FOOLS_2027, before)).toMatchObject({
		created: true,
	});
	expect(await ensureSeasonPack(APRIL_FOOLS_2027, before)).toMatchObject({
		reason: "exists",
	});
	const set = await ChallengeSetModel.findOne({ seasonKey: key }).lean();
	expect(set).toMatchObject({ enabled: true, expiresAt, unlockAt });
	expect(await ChallengeModel.countDocuments({ setId: set?._id })).toBe(
		challenges.length
	);
	expect(
		await ChallengeSetRewardModel.countDocuments({ setId: set?._id })
	).toBe(rewards.length);
});

test("a run after 8 April makes nothing", async () => {
	await seedCatalog();
	expect(
		await ensureSeasonPack(APRIL_FOOLS_2027, expiresAt ?? new Date())
	).toMatchObject({ created: false, reason: "ended" });
});
