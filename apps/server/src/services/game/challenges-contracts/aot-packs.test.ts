// The Attack on Teufort campaign (#1626): the packs that came over from the
// old site get their pictures, the missing class steps and the switch, once,
// and what staff change after that stays.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	LawModuleModel,
	StoreItemModel,
	UserChallengeModel,
} from "@hype/db";
import { ChallengesSectionSchema, LawFilterSchema } from "@hype/game-contract";

import {
	AOT_STEP_XP,
	AOT_STEPS,
	AOT_UNLOCK_AT,
	ensureAotPacks,
} from "../../challenges/aot-packs";
import { startLiveSets } from "../../challenges/auto-start";
import {
	A,
	join,
	sectionOf,
	seedStore,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";

setupSuite();

const STEPS = Object.values(AOT_STEPS).flat();
const CODES = [...new Set(STEPS.map((s) => s.code))];
const AOT = { any: ["*attack on teufort"] };

/** The packs as the old site left them: Scout on, five classes off. */
beforeEach(async () => {
	await seedStore();
	const modules = await LawModuleModel.insertMany(
		CODES.map((code) => ({ code }))
	);
	const damage = modules.find((m) => m.code === "damage")?._id;
	const category = await ChallengeCategoryModel.create({
		enabled: true,
		legacyId: 42,
		name: "Attack on Teufort",
	});
	const sets = await ChallengeSetModel.insertMany(
		[
			[79, "CTF", true],
			[80, "Scout", true],
			[84, "Heavy", false],
			[85, "Engineer", false],
			[86, "Medic", false],
			[87, "Sniper", false],
			[88, "Spy", false],
		].map(([legacyId, name, enabled]) => ({
			categoryId: category._id,
			enabled: Boolean(enabled),
			legacyId: Number(legacyId),
			name: String(name),
			publishedAt: null,
			unlockAt: enabled ? AOT_UNLOCK_AT : null,
		}))
	);
	const idOf = (legacyId: number) =>
		sets.find((s) => s.legacyId === legacyId)?._id;
	await ChallengeModel.insertMany([
		{
			filter: {
				gamemodes: AOT,
				target: { kind: "robot", sameTeam: false, self: false },
				v: 1,
			},
			lawModuleId: damage,
			legacyId: 460,
			name: "Defend the Bomb in CTF",
			points: 10,
			setId: idOf(79),
		},
		{
			filter: { gamemodes: AOT, v: 1 },
			lawModuleId: damage,
			legacyId: 512,
			name: "Heal Teammates as Engineer",
			points: 1500,
			setId: idOf(85),
			unlockAt: null,
		},
		{
			filter: { gamemodes: AOT, killTypes: { any: [30] }, v: 1 },
			lawModuleId: damage,
			legacyId: 513,
			name: "Sentry Eliminations as Engineer",
			points: 300,
			setId: idOf(85),
			unlockAt: null,
		},
	]);
});

const setOf = async (legacyId: number) => {
	const set = await ChallengeSetModel.findOne({ legacyId }).lean();
	if (!set) {
		throw new Error(`no set ${legacyId}`);
	}
	return set;
};
const stepOf = async (legacyId: number) =>
	await ChallengeModel.findOne({ legacyId }).lean();

describe("the Attack on Teufort packs", () => {
	test("every new step has a rule the game can read, and its own class", () => {
		for (const [cls, steps] of Object.entries(AOT_STEPS)) {
			expect(steps).toHaveLength(7);
			for (const step of steps) {
				expect(LawFilterSchema.parse(step.filter)).toEqual(step.filter);
				expect(step.filter.self?.classes?.map(String)).toEqual([cls]);
				expect(step.filter.gamemodes).toEqual(AOT);
			}
		}
		expect(new Set(STEPS.map((s) => s.key)).size).toBe(STEPS.length);
	});

	test("the missing classes get their steps, rewards, picture and switch, once", async () => {
		const made = await ensureAotPacks();
		expect(made).toMatchObject({
			corrected: 3,
			enabled: ["heavy", "engineer", "medic", "sniper", "spy"],
			missing: [],
		});
		expect(made.added).toEqual(STEPS.map((s) => s.key));
		expect(made.pictures).toHaveLength(7);

		const medic = await setOf(86);
		expect(medic).toMatchObject({
			enabled: true,
			image: "/art/challenges/aot/medic.webp",
			unlockAt: AOT_UNLOCK_AT,
		});
		expect(await ChallengeModel.countDocuments({ setId: medic._id })).toBe(7);
		const rewards = await ChallengeRewardModel.find({}).lean();
		expect(rewards).toHaveLength(STEPS.length);
		expect(rewards.every((r) => r.quantity === AOT_STEP_XP)).toBe(true);

		expect(await ensureAotPacks()).toEqual({
			added: [],
			corrected: 0,
			enabled: [],
			missing: [],
			pictures: [],
		});
	});

	test("the three old steps count what their name says", async () => {
		await ensureAotPacks();
		expect((await stepOf(460))?.filter).toEqual({ gamemodes: AOT, v: 1 });
		expect((await stepOf(512))?.name).toBe("Repair Buildings as Engineer");
		const kill = await LawModuleModel.findOne({ code: "kill" }).lean();
		expect(String((await stepOf(513))?.lawModuleId)).toBe(String(kill?._id));
		// A step with no date would stay locked for good.
		expect((await stepOf(513))?.unlockAt).toEqual(AOT_UNLOCK_AT);
	});

	test("what staff change stays: a picture, and a pack turned off", async () => {
		await ChallengeSetModel.updateOne(
			{ legacyId: 80 },
			{ $set: { image: "https://titan.tf/own.webp" } }
		);
		await ensureAotPacks();
		await ChallengeSetModel.updateOne(
			{ legacyId: 88 },
			{ $set: { enabled: false } }
		);
		expect((await ensureAotPacks()).enabled).toEqual([]);
		expect((await setOf(88)).enabled).toBe(false);
		expect((await setOf(80)).image).toBe("https://titan.tf/own.webp");
	});

	test("no pack goes on while a goal or the XP item is missing", async () => {
		await StoreItemModel.deleteOne({ legacyId: 2302 });
		await LawModuleModel.deleteOne({ code: "heal" });
		expect(await ensureAotPacks()).toMatchObject({
			added: [],
			enabled: [],
			missing: ["heal", "2302"],
		});
		expect((await setOf(86)).enabled).toBe(false);
	});

	test("nothing happens without the packs of the old site", async () => {
		await ChallengeSetModel.deleteMany({});
		expect(await ensureAotPacks()).toMatchObject({ added: [], missing: [] });
	});

	test("a player on a server gets the new steps with their rules", async () => {
		await ensureAotPacks();
		const userId = await join(A);
		await suite.sim.heartbeat();
		await suite.sim.drain();
		await startLiveSets();
		expect(
			await UserChallengeModel.countDocuments({ status: "active", userId })
		).toBe(STEPS.length + 3);
		const snap = await suite.sim.snapshot(A, { sections: ["challenges"] });
		const { items } = ChallengesSectionSchema.parse(
			sectionOf(snap, "challenges")
		);
		const revive = items.find((i) => i.name === "Revive Teammates as Medic");
		expect(revive).toMatchObject({ goal: 15, module: "revive_player" });
		expect(revive?.filter.target).toBeUndefined();
	});
});
