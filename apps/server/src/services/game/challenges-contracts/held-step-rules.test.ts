// The tasks on hold since 17 Dec get their right rules (#1773): only held
// rows change, a copy is kept, a second run changes nothing, progress stays.
import { describe, expect, test } from "bun:test";
import {
	ChallengeModel,
	ChallengeSetModel,
	ContractTaskModel,
	LawModuleModel,
	mongoose,
	UserChallengeModel,
} from "@hype/db";
import { LawFilterSchema, readLegacyLaw } from "@hype/game-contract";

import {
	A,
	type Id,
	join,
	seedChallenges,
	setupSuite,
} from "./challenges-contracts.fixtures";
import {
	gameFit,
	isPausedRule,
	mapFit,
	PAUSED_GAMEMODE,
	serverModes,
} from "./game-fit";
import {
	contractTaskRule,
	HELD_STEP_BACKUPS,
	HELD_STEP_RULES,
	updateHeldSteps,
} from "./held-step-rules";

setupSuite();

const HELD = { gamemodes: { any: [PAUSED_GAMEMODE] }, v: 1 };
const BOSS_LAW = "red!SELF,robot!ENEMY,name;Giant Soldier Boss";
const BOSS_MAP = "*mvm_ma_ep1_";
const ruleOf = (title: string) => {
	const rule = HELD_STEP_RULES[title];
	if (!rule) {
		throw new Error(`no rule for ${title}`);
	}
	return rule;
};

describe("the rules", () => {
	test("every rule can be read and is not on hold", () => {
		expect(Object.keys(HELD_STEP_RULES)).toHaveLength(5);
		for (const { filter } of Object.values(HELD_STEP_RULES)) {
			expect(LawFilterSchema.safeParse(filter).success).toBe(true);
			expect(isPausedRule(filter)).toBe(false);
		}
	});

	test("x1000 shotgun damage counts on Orange x1000 only", () => {
		const { filter } = ruleOf("Deal Shotgun Damage in Orange x1000");
		const on = (tag: string) => gameFit(filter, "damage", serverModes([tag]));
		expect(on("x1000")).toBe("here");
		expect(on("mvm")).toBe("elsewhere");
		expect(mapFit(filter, "cp_orange_x6")).toBe(true);
		expect(mapFit(filter, "mvm_decoy")).toBe(false);
		const weapons = filter.self?.weaponClasses?.any ?? [];
		expect(weapons).toContain("tf_weapon_shotgun_soldier");
		expect(weapons).not.toContain("tf_weapon_shotgun_building_rescue");
	});

	test("the boss counts on Machine Attacks, Episode 1 maps", () => {
		const { filter, module } = ruleOf("Eliminate Giant Soldier Boss");
		expect(module).toBe("kill_all");
		expect(mapFit(filter, "mvm_ma_ep1_3_v4")).toBe(true);
		expect(mapFit(filter, "mvm_ma_ep2_1")).toBe(false);
		expect(filter.target?.name?.value).toBe("Giant Soldier Boss");
	});

	test("a contract task by its old rule; any other only when staff say so", () => {
		const law = (parameters: string, mode: string, map = "") =>
			readLegacyLaw(parameters, map, mode).filter;
		const boss = contractTaskRule(
			law(BOSS_LAW, "", BOSS_MAP),
			"kill_all",
			false
		);
		expect(boss?.filter).toEqual(ruleOf("Eliminate Giant Soldier Boss").filter);
		const anywhere = law(BOSS_LAW, "*machine attacks");
		expect(contractTaskRule(anywhere, "kill_all", false)).toBeNull();
		const other = law("red!SELF", "*machine attacks");
		expect(contractTaskRule(other, "win_wave", false)).toBeNull();
		expect(contractTaskRule(other, "win_wave", true)?.filter).toEqual(other);
		expect(contractTaskRule(law("", "*mvm"), "kill", true)).toBeNull();
		expect(contractTaskRule(null, "kill", true)).toBeNull();
	});
});

/** A pack with the five held steps, one in play, and two held contract tasks. */
async function seedHeld(userId: Id) {
	const { set } = await seedChallenges(userId, A);
	const { set: off } = await seedOffPack(set.categoryId);
	await LawModuleModel.insertMany([
		{ code: "damage_tank" },
		{ code: "kill_all" },
	]);
	const modules = await LawModuleModel.find({}, { code: 1 }).lean();
	const idOf = (code: string) => modules.find((m) => m.code === code)?._id;
	const steps = await ChallengeModel.insertMany(
		Object.entries(HELD_STEP_RULES).map(([name, rule]) => ({
			filter: HELD,
			lawModuleId: idOf(rule.module),
			name,
			points: 5,
			setId: rule.packStaysOff ? off._id : set._id,
		}))
	);
	await UserChallengeModel.insertMany(
		steps.map((step, i) => ({
			challengeId: step._id,
			completedAt: i % 2 ? new Date() : null,
			progress: i % 2 ? 5 : 3,
			setId: step.setId,
			status: i % 2 ? "completed" : "active",
			steamId: A,
			userId,
		}))
	);
	await ContractTaskModel.insertMany([
		{
			data: {
				gamemode: "*machine attacks",
				map: BOSS_MAP,
				parameters: BOSS_LAW,
			},
			description: "Defeat Giant Soldier Boss on Episode 1",
			filter: HELD,
			lawModuleId: idOf("kill_all"),
		},
		{
			data: { gamemode: "*machine attacks", parameters: "red!SELF" },
			description: "Something else",
			filter: HELD,
			lawModuleId: idOf("kill"),
		},
	]);
	return { off };
}

async function seedOffPack(categoryId: unknown) {
	const set = await ChallengeSetModel.create({
		categoryId,
		enabled: false,
		name: "Yiresa",
	});
	return { set };
}

const progressRows = () =>
	UserChallengeModel.collection.find({}).sort({ _id: 1 }).toArray();
const copies = () =>
	mongoose.connection
		.collection(HELD_STEP_BACKUPS)
		.countDocuments({ filter: HELD });
const titles = (rows: { title: string }[]) => rows.map((r) => r.title).sort();
const heldNames = async () => {
	const rows = await ChallengeModel.find({}, { filter: 1, name: 1 }).lean();
	return rows
		.filter((row) => row.filter && isPausedRule(row.filter))
		.map((row) => row.name)
		.sort();
};

describe("updating the held rows", () => {
	test("a dry run writes nothing", async () => {
		await seedHeld(await join(A));
		const report = await updateHeldSteps(null);
		expect(report.changes).toHaveLength(6);
		expect(report.written).toBe(0);
		expect(await copies()).toBe(0);
		expect(await heldNames()).toHaveLength(5);
	});

	test("each group once, with a copy, and no progress row changes", async () => {
		const { off } = await seedHeld(await join(A));
		const before = await progressRows();
		const first = await updateHeldSteps("first");
		expect(first.written).toBe(4);
		expect(titles(first.kept)).toEqual(["Something else"]);
		expect(await copies()).toBe(4);
		expect(await heldNames()).toEqual([
			"Damage Tanks with Crits",
			"Deal Shotgun Damage in Orange x1000",
		]);
		expect((await updateHeldSteps("first")).written).toBe(0);
		expect((await updateHeldSteps("second")).written).toBe(2);
		expect(await heldNames()).toEqual([]);
		expect(await copies()).toBe(6);
		expect(await progressRows()).toEqual(before);
		const pack = await ChallengeSetModel.findById(off._id).lean();
		expect(pack?.enabled).toBe(false);
	});

	test("a row with another law code, or a Yiresa pack that is on, stays", async () => {
		const { off } = await seedHeld(await join(A));
		await ChallengeSetModel.updateOne(
			{ _id: off._id },
			{ $set: { enabled: true } }
		);
		const damage = await LawModuleModel.findOne({ code: "damage" }).lean();
		await ChallengeModel.updateOne(
			{ name: "Destroy Sentry Busters" },
			{ $set: { lawModuleId: damage?._id } }
		);
		const report = await updateHeldSteps("first");
		expect(report.written).toBe(2);
		expect(titles(report.kept)).toEqual([
			"Destroy Sentry Busters",
			"Eliminate Black Box Soldiers",
			"Something else",
		]);
	});
});
