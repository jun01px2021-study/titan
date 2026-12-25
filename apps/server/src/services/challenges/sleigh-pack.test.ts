// The campaign of Smissmas Sleigh Run (#2046): made by itself every December
// with the cap of that year, once, and never outside December.
import { beforeEach, describe, expect, test } from "bun:test";

import { ARCADE_TASK_RULES } from "@hype/contracts/arcade-tasks";
import { sleighHatFor } from "@hype/contracts/flair-sleigh";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import {
	ChallengeModel,
	ChallengeSetModel,
	LawModuleModel,
	StoreItemModel,
} from "@hype/db";

import { setupTestDb } from "../commerce/test-helpers";
import { ensureSleighPack, sleighPack } from "./sleigh-pack";

setupTestDb("sleigh-pack");

const DECEMBER = new Date("2026-12-25T10:00:00Z");
const capItem = (year: number) =>
	siteItemLegacyId({ id: sleighHatFor(year) ?? "", source: "flair" }) ?? 0;

beforeEach(async () => {
	await Promise.all([
		ChallengeModel.deleteMany({}),
		ChallengeSetModel.deleteMany({}),
		LawModuleModel.deleteMany({}),
		StoreItemModel.deleteMany({}),
	]);
	await LawModuleModel.insertMany(
		sleighPack(2026).challenges.map(({ module }) => ({ code: module }))
	);
	await StoreItemModel.insertMany(
		[2302, 2303].map((legacyId) => ({ legacyId, name: `item ${legacyId}` }))
	);
});

describe("the sleigh campaign", () => {
	test("made once, with the cap of its year and the dates of December", async () => {
		expect(await ensureSleighPack(DECEMBER)).toMatchObject({ created: true });
		expect(await ensureSleighPack(DECEMBER)).toMatchObject({
			reason: "exists",
		});
		const [set] = await ChallengeSetModel.find({}).lean();
		expect(set).toMatchObject({
			enabled: true,
			expiresAt: new Date("2027-01-01T00:00:00Z"),
			seasonKey: "sleigh-run-2026",
		});
		expect(await ChallengeModel.countDocuments({ setId: set?._id })).toBe(3);
		const cap = await StoreItemModel.findOne({
			legacyId: capItem(2026),
		}).lean();
		expect(cap).toMatchObject({ isMarketable: false, isTradable: false });
	});

	test("nothing before or after, and a new one next December", async () => {
		expect(await ensureSleighPack(new Date("2026-11-30T23:59:59Z"))).toBeNull();
		expect(await ensureSleighPack(new Date("2027-01-01T00:00:00Z"))).toBeNull();
		expect(await ChallengeSetModel.countDocuments({})).toBe(0);
		await ensureSleighPack(DECEMBER);
		expect(
			await ensureSleighPack(new Date("2027-12-01T00:10:00Z"))
		).toMatchObject({ created: true, key: "sleigh-run-2027" });
		expect(capItem(2027)).not.toBe(capItem(2026));
	});

	test("counts only what the website checks itself", () => {
		for (const { module, points } of sleighPack(2026).challenges) {
			expect(Object.keys(ARCADE_TASK_RULES)).toContain(module);
			expect(points).toBeGreaterThan(0);
		}
	});

	test("a December without a cap still pays XP and Gems", () => {
		expect(sleighPack(2040).rewards).toHaveLength(2);
	});
});
