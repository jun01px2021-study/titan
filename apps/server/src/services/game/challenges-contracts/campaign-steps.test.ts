// A campaign without a step to play is never listed (titantf/titan#2000), one
// whose steps are all on hold has ended, and Christmas Wonderland is back.
import { describe, expect, test } from "bun:test";

import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	LawModuleModel,
	mongoose,
	UserChallengeModel,
} from "@hype/db";
import {
	ChallengeCatalogSchema,
	ChallengesSectionSchema,
	LawFilterSchema,
} from "@hype/game-contract";

import { startLiveSets } from "../../challenges/auto-start";
import { shownSteps } from "../../challenges/campaign-steps";
import { bringChristmasBackOnce } from "../../challenges/christmas-wonderland";
import {
	CHRISTMAS_SET,
	CHRISTMAS_SET_WORDS,
	CHRISTMAS_STEP_WORDS,
	CHRISTMAS_STEPS,
} from "../../challenges/christmas-wonderland-data";
import { buildHub } from "../../challenges/hub";
import { setLeaderboard } from "../../challenges/leaderboards";
import { clearCatalogCache } from "./challenge-catalog";
import {
	A,
	DAY,
	type Id,
	join,
	sectionOf,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";
import { mapFit, PAUSED_GAMEMODE } from "./game-fit";

setupSuite();

const SINCE = new Date(Date.now() - DAY);
const HELD = { gamemodes: { any: [PAUSED_GAMEMODE] }, v: 1 };
/** The plugin reads this many map rules; one more makes a rule unreadable. */
const PLUGIN_MAP_RULES = 8;

async function makeSet(name: string, filters: readonly object[]) {
	const [category, law] = await Promise.all([
		ChallengeCategoryModel.create({ name: `${name} group` }),
		LawModuleModel.findOneAndUpdate(
			{ code: "kill" },
			{},
			{ returnDocument: "after", upsert: true }
		).lean(),
	]);
	const set = await ChallengeSetModel.create({
		categoryId: category._id,
		enabled: true,
		name,
		unlockAt: SINCE,
	});
	const steps = await ChallengeModel.create(
		filters.map((filter, i) => ({
			filter,
			lawModuleId: law?._id,
			name: `${name} ${i}`,
			points: 10,
			setId: set._id,
			unlockAt: SINCE,
		}))
	);
	return { set, steps };
}

const hubSets = async (userId: Id) =>
	(await buildHub(userId)).categories.flatMap((c) => c.sets);

const gameItems = async () => {
	const snap = await suite.sim.snapshot(A, { sections: ["challenges"] });
	return ChallengesSectionSchema.parse(sectionOf(snap, "challenges")).items;
};

const catalogNames = async () => {
	clearCatalogCache();
	const res = await suite.sim.request("GET", "/challenges/catalog");
	const { sets } = ChallengeCatalogSchema.parse(await res.json());
	return sets.map((s) => s.name).sort();
};

test("shownSteps: the ones in play, else the held ones of an ended campaign", () => {
	const open = { filter: { v: 1 } };
	const held = { filter: HELD };
	expect(shownSteps([open, held, {}])).toEqual({
		ended: false,
		steps: [open, {}],
	});
	expect(shownSteps([held])).toEqual({ ended: true, steps: [held] });
	expect(shownSteps([])).toEqual({ ended: false, steps: [] });
});

describe("lists of campaigns", () => {
	test("every listed campaign has steps", async () => {
		const userId = await join(A);
		await makeSet("Open", [{ v: 1 }, HELD]);
		await makeSet("Over", [HELD, HELD]);
		await makeSet("Empty", []);
		const sets = await hubSets(userId);
		expect(sets.map((s) => s.name).sort()).toEqual(["Open", "Over"]);
		expect(sets.filter((s) => s.challenges.length === 0)).toEqual([]);
		expect(await catalogNames()).toEqual(["Open"]);
	});

	test("one that ended keeps its steps and what the player did", async () => {
		const userId = await join(A);
		const { set, steps } = await makeSet("Over", [HELD, HELD]);
		await UserChallengeModel.create(
			steps.map((step, i) => ({
				challengeId: step._id,
				completedAt: i === 0 ? SINCE : null,
				progress: i === 0 ? 10 : 4,
				setId: set._id,
				status: i === 0 ? ("completed" as const) : ("active" as const),
				steamId: A,
				userId,
			}))
		);
		const [over] = await hubSets(userId);
		expect(over).toMatchObject({ buckets: ["expired"], expired: true });
		expect(over?.challenges.map((c) => c.progress).sort()).toEqual([10, 4]);
		// No "Mode: Paused" under a step.
		expect(over?.challenges.flatMap((c) => c.rules?.modes ?? [])).toEqual([]);
		expect(await gameItems()).toEqual([]);
		// Its board still counts both steps: one of two is not enough.
		expect((await setLeaderboard(set._id)).rows).toEqual([]);
		await UserChallengeModel.updateMany(
			{ setId: set._id, status: "active" },
			{ completedAt: SINCE, status: "completed" }
		);
		expect((await setLeaderboard(set._id)).rows).toHaveLength(1);
	});

	test("somebody new sees it as ended too, and it starts for nobody", async () => {
		const userId = await join(A);
		await makeSet("Over", [HELD]);
		const open = await makeSet("Open", [{ v: 1 }, HELD]);
		await startLiveSets();
		const rows = await UserChallengeModel.find({ userId }).lean();
		expect(rows.map((r) => String(r.challengeId))).toEqual([
			String(open.steps[0]?._id),
		]);
		const over = (await hubSets(userId)).find((s) => s.name === "Over");
		expect(over).toMatchObject({ buckets: [], expired: true });
	});
});

describe("Christmas Wonderland", () => {
	const ids = Object.keys(CHRISTMAS_STEPS);
	const oid = (id: string) => new mongoose.Types.ObjectId(id);

	/** The set and its five steps as the hold left them. */
	async function seedChristmas() {
		const category = await ChallengeCategoryModel.create({ name: "Winter" });
		const law = await LawModuleModel.create({ code: "win_round" });
		await ChallengeSetModel.create({
			_id: oid(CHRISTMAS_SET),
			categoryId: category._id,
			description: "From 25 Dec, 2019 to 31 Jan, 2020",
			enabled: true,
			name: "Christmas Wonderland",
			unlockAt: SINCE,
		});
		await ChallengeModel.create(
			ids.map((id) => ({
				_id: oid(id),
				description: "on Christmas Wonderland",
				filter: HELD,
				lawModuleId: law._id,
				name: `Step ${id.slice(-1)}`,
				points: 5,
				setId: oid(CHRISTMAS_SET),
				unlockAt: SINCE,
			}))
		);
	}

	test("its rules fit the game and take winter maps in any mode", () => {
		for (const filter of Object.values(CHRISTMAS_STEPS)) {
			expect(LawFilterSchema.parse(filter)).toEqual(filter);
			expect(filter.maps?.any?.length).toBeLessThanOrEqual(PLUGIN_MAP_RULES);
			expect(filter.gamemodes).toBeUndefined();
			expect(mapFit(filter, "mvm_Snowpine_rc1")).toBe(true);
			expect(mapFit(filter, "koth_krampus")).toBe(true);
			expect(mapFit(filter, "pl_badwater")).toBe(false);
		}
	});

	test("the five steps are back once, with every player's row as it was", async () => {
		const userId = await join(A);
		await seedChristmas();
		await UserChallengeModel.create(
			ids.map((id, i) => ({
				challengeId: oid(id),
				completedAt: i === 0 ? SINCE : null,
				progress: i,
				setId: oid(CHRISTMAS_SET),
				status: i === 0 ? ("completed" as const) : ("active" as const),
				steamId: A,
				userId,
			}))
		);
		const rows = () => UserChallengeModel.find().sort({ _id: 1 }).lean();
		const before = await rows();
		expect((await hubSets(userId))[0]?.expired).toBe(true);

		const done = await bringChristmasBackOnce();
		expect(done?.before.map(({ id }) => id)).toEqual([...ids, CHRISTMAS_SET]);
		expect(done?.left).toEqual([]);
		expect(await bringChristmasBackOnce()).toBeNull();
		expect(await rows()).toEqual(before);

		const [set] = await hubSets(userId);
		expect(set).toMatchObject({
			buckets: ["active"],
			description: CHRISTMAS_SET_WORDS,
			expired: false,
		});
		expect(set?.challenges).toHaveLength(ids.length);
		const steps = await ChallengeModel.find().lean();
		for (const step of steps) {
			expect(step.filter).toEqual(CHRISTMAS_STEPS[String(step._id)]);
			expect(step).toMatchObject({
				description: CHRISTMAS_STEP_WORDS,
				points: 5,
			});
		}
		// The game gets the four that are left to do.
		expect(await gameItems()).toHaveLength(ids.length - 1);
	});

	test("a step that staff changed since stays as it is", async () => {
		await seedChristmas();
		const [first = ""] = ids;
		await ChallengeModel.updateOne(
			{ _id: oid(first) },
			{ $set: { filter: { v: 1 } } }
		);
		expect((await bringChristmasBackOnce())?.left).toEqual([first]);
		const step = await ChallengeModel.findById(first).lean();
		expect(step).toMatchObject({
			description: "on Christmas Wonderland",
			filter: { v: 1 },
		});
	});
});
