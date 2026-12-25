// The settings staff give a season ahead of time (#534, ./plan-admin.ts),
// against the local replica set: what they change when the season opens, what
// they change while it runs, and what they never touch. Shared setup in
// seasons.fixtures.ts.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	SEASON_BOSSES,
	type SeasonPlanInput,
} from "@hype/contracts/season-plans";
import {
	CampaignModel,
	mongoose,
	SeasonGoalModel,
	SeasonModel,
	SeasonPlanModel,
	ServerLogModel,
} from "@hype/db";
import { SEASONAL_BOSS_PICKS } from "@hype/game-contract";

import { seasonBossAt } from "./boss";
import { runSeasonGoals } from "./goal";
import { saveSeasonPlan, seasonPlans } from "./plan-admin";
import { ensureSeasons, seasonAtTime, seasonByNumber } from "./seasons";
import { DEC_2026, NOV_2026, setupSeasonsDatabase } from "./seasons.fixtures";

const GOALS = { healing: 5_000_000, kills: 5000, rounds: 500 };
const ACTOR = { id: new mongoose.Types.ObjectId(), name: "Staff" };

setupSeasonsDatabase();

const COLLECTIONS = [CampaignModel, SeasonGoalModel, ServerLogModel] as const;

beforeAll(async () => {
	await Promise.all(COLLECTIONS.map((m) => m.init()));
});

beforeEach(async () => {
	await Promise.all([
		CampaignModel.deleteMany({}),
		SeasonGoalModel.deleteMany({}),
		ServerLogModel.deleteMany({}),
	]);
	await ensureSeasons(NOV_2026);
});

const save = (
	number: number,
	patch: Partial<SeasonPlanInput>,
	now = NOV_2026
) =>
	saveSeasonPlan(
		number,
		{ boss: "any", goals: null, name: null, reason: "Test", ...patch },
		ACTOR,
		now
	);

/** The error's words, or null when the save went through. */
const refusal = (work: Promise<unknown>): Promise<string | null> =>
	work.then(
		() => null,
		(error: Error) => error.message
	);

const nameOf = async (number: number) => (await seasonByNumber(number))?.name;
const lines = () => ServerLogModel.countDocuments({});

describe("the list", () => {
	test("the running season and the next three, all automatic", async () => {
		const { items } = await seasonPlans(NOV_2026);
		expect(items.map((s) => [s.number, s.name, s.running])).toEqual([
			[1, "Season 1", true],
			[2, "Season 2", false],
			[3, "Season 3", false],
			[4, "Season 4", false],
		]);
		expect(items[1]).toMatchObject({
			boss: "any",
			endsAt: "2027-01-01T00:00:00.000Z",
			goalMade: null,
			goals: null,
			ownName: null,
			startsAt: "2026-12-01T00:00:00.000Z",
		});
	});

	test("empty before Season 1", async () => {
		await SeasonModel.deleteMany({});
		expect((await seasonPlans(NOV_2026)).items).toEqual([]);
	});
});

describe("the name", () => {
	test("a later season opens with it, and no season opens early", async () => {
		const { items } = await save(2, { name: "Frost Season" });
		expect(items[1]).toMatchObject({
			name: "Frost Season",
			ownName: "Frost Season",
		});
		expect(await SeasonModel.countDocuments({})).toBe(1);
		// Also before the rollover job made the document.
		expect((await seasonAtTime(DEC_2026))?.name).toBe("Frost Season");
		await ensureSeasons(DEC_2026);
		expect(await nameOf(2)).toBe("Frost Season");
		expect(await nameOf(1)).toBe("Season 1");
	});

	test("the running season changes at once, with its battle pass", async () => {
		const pass = {
			endsAt: DEC_2026,
			name: "Season 1",
			seasonNumber: 1,
			slug: "season-1",
			startsAt: NOV_2026,
		};
		await CampaignModel.create(pass);
		await save(1, { name: "First Season" });
		expect(await nameOf(1)).toBe("First Season");
		expect((await CampaignModel.findOne({}).lean())?.name).toBe("First Season");
		// Empty again: the numbered name.
		await save(1, {});
		expect(await nameOf(1)).toBe("Season 1");
		// A pass that staff named themselves keeps its name.
		await CampaignModel.updateOne({}, { $set: { name: "Staff's pass" } });
		await save(1, { name: "Opening Season" });
		expect((await CampaignModel.findOne({}).lean())?.name).toBe("Staff's pass");
	});
});

describe("what can no longer change", () => {
	test("a season that has ended", async () => {
		await ensureSeasons(DEC_2026);
		expect(await refusal(save(1, { name: "Too late" }, DEC_2026))).toContain(
			"has ended"
		);
		expect(await nameOf(1)).toBe("Season 1");
		expect(await SeasonPlanModel.countDocuments({})).toBe(0);
		expect(await lines()).toBe(0);
	});

	test("a season too far ahead is not found", async () => {
		expect(await refusal(save(5, { name: "Far away" }))).toBe(
			"Season not found"
		);
	});

	test("a goal that is made; the name still can", async () => {
		await SeasonGoalModel.create({ goals: GOALS, season: 1 });
		expect(
			await refusal(save(1, { goals: { ...GOALS, kills: 9000 } }))
		).toContain("can no longer change");
		const { items } = await save(1, { name: "First Season" });
		expect(items[0]).toMatchObject({ goalMade: GOALS, name: "First Season" });
	});
});

describe("the community goal", () => {
	test("is made from the amounts of staff, once", async () => {
		// The automatic one waits for a week of play; this one does not.
		const dayTwo = new Date("2026-11-02T00:00:00Z");
		expect((await runSeasonGoals(dayTwo)).opened).toBe(false);
		await save(1, { goals: GOALS }, dayTwo);
		expect((await runSeasonGoals(dayTwo)).opened).toBe(true);
		expect((await runSeasonGoals(dayTwo)).opened).toBe(false);
		const goal = await SeasonGoalModel.findOne({ season: 1 }).lean();
		expect(goal?.goals).toMatchObject(GOALS);
	});
});

describe("the boss", () => {
	test("is the running season's, and both until staff pick one", async () => {
		expect(await seasonBossAt(NOV_2026)).toBe("any");
		await save(2, { boss: "merasmus" });
		expect(await seasonBossAt(NOV_2026)).toBe("any");
		expect(await seasonBossAt(DEC_2026)).toBe("merasmus");
	});

	test("the site and the game contract know the same ones", () => {
		expect([...SEASONAL_BOSS_PICKS]).toEqual([...SEASON_BOSSES]);
	});
});

describe("the staff log", () => {
	test("one line per change with before, after and reason; none for the same", async () => {
		await save(2, { boss: "monoculus", name: "Frost Season" });
		await save(2, { boss: "monoculus", name: "Frost Season" });
		expect(await lines()).toBe(1);
		const text = JSON.stringify(await ServerLogModel.findOne({}).lean());
		for (const part of [
			"Season 2",
			"Frost Season",
			"any to monoculus",
			"Test",
		]) {
			expect(text).toContain(part);
		}
	});
});
