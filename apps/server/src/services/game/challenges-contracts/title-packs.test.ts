// The campaigns that pay titles (#1715): made once from the loaded roster, one
// contract per Legend that has been awake; a title is paid once per player,
// also on a retry; players who helped before are credited once; servers get all
// seven Legends for the eggs; the single contracts are offered only where
// special robots appear.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	ChallengeModel,
	ChallengeSetModel,
	ContractModel,
	ContractOfferModel,
	InventoryItemModel,
	LegendBossModel,
	LegendDamageModel,
	LegendHuntModel,
	StoreItemModel,
	TitleGrantModel,
	UserChallengeModel,
} from "@hype/db";

import { creditLegendHelpers } from "../../challenges/legend-credit";
import { SPECIAL_ROBOT_MODULES } from "../../challenges/special-robots";
import {
	ensureTitlePacks,
	legendStepKey,
	OLD_LEGEND_TEXT,
} from "../../challenges/title-packs";
import { SPECIAL_ROBOT_PACK } from "../../challenges/title-packs-data";
import { gameLegends } from "../../legends/game-read";
import {
	A,
	B,
	counters,
	DAY,
	type Id,
	join,
	result,
	seedStore,
	setupSuite,
} from "./challenges-contracts.fixtures";
import { contractOfferDetail, contractOffers } from "./contract-offers";
import { seedJobs } from "./job-pool/seed";
import { SPECIAL_ROBOT_JOBS } from "./job-pool/special-robot-jobs";

setupSuite();
beforeEach(async () => {
	await seedStore();
});

const NAMES = ["Test One", "Test Two", "Test Three"] as const;
const SEASON = 1;
/** Before LEGENDS_ALL_AWAKE_AT: after it no Legend sleeps. */
const EARLIER = new Date("2026-12-10T12:00:00Z");
const daysAfter = (at: Date, days: number) =>
	new Date(at.getTime() + days * DAY);
/**
 * The packs, open since yesterday: the sim's clock counts whole seconds, so
 * progress in the second a pack opens would come before it.
 */
const openPacks = () => ensureTitlePacks(daysAfter(new Date(), -1));

/** A hunt with a beaten Legend, one awake and one that sleeps at EARLIER. */
async function roster(season = SEASON, at = new Date()): Promise<Id[]> {
	const now = at.getTime();
	const hunt = await LegendHuntModel.create({
		endsAt: new Date(now + 30 * DAY),
		launchAt: new Date(now - 10 * DAY),
		season,
	});
	const rows = await LegendBossModel.insertMany(
		NAMES.map((name, i) => ({
			beatenAt: i === 0 ? new Date(now - DAY) : null,
			className: "medic",
			damage: i === 0 ? 1_000_000 : 0,
			hunt: hunt._id,
			maxHealth: 1_000_000,
			name,
			robotHealth: 20_000,
			season,
			slot: i + 1,
			steamId: `7656119800000010${i}`,
			team: i % 2 === 0 ? "red" : "blu",
			wakesAt: new Date(now + (i === 2 ? 20 : -5) * DAY),
		}))
	);
	return rows.map((row) => row._id);
}

const stepOf = async (stepKey: string) => {
	const step = await ChallengeModel.findOne({ stepKey }).lean();
	if (!step) {
		throw new Error(`no step ${stepKey}`);
	}
	return step;
};

/** The player reports the last bit of the step, as the game does. */
async function finishStep(userId: Id, steamId: string, stepKey: string) {
	const step = await stepOf(stepKey);
	const row = await UserChallengeModel.findOneAndUpdate(
		{ challengeId: step._id, userId },
		{
			$set: { completedAt: null, progress: step.points - 1, status: "active" },
			$setOnInsert: { setId: step.setId, steamId },
		},
		{ returnDocument: "after", upsert: true }
	).lean();
	const id = counters(steamId, { [`challenge:${row?._id}`]: 1 });
	expect((await result(id))?.status).toBe("applied");
	const after = await UserChallengeModel.findById(row?._id).lean();
	expect(after?.status).toBe("completed");
}

/** Open grants and copies of the title `key` one player has. */
async function titlesOf(userId: Id, key: string) {
	const item = await StoreItemModel.findOne({ titleKey: key }).lean();
	const [grants, copies] = await Promise.all([
		TitleGrantModel.countDocuments({ key, removedAt: null, userId }),
		InventoryItemModel.countDocuments({ itemId: item?._id, userId }),
	]);
	return { copies, grants };
}

const ONE = { copies: 1, grants: 1 };
const NONE = { copies: 0, grants: 0 };

describe("the packs", () => {
	test("come from the roster, once, with no contract for a sleeping Legend", async () => {
		await roster(SEASON, EARLIER);
		const first = await ensureTitlePacks(EARLIER);
		expect(first).toEqual({
			added: 2 + SPECIAL_ROBOT_PACK.steps.length,
			created: ["legends-s1", "special-robots"],
			parked: 0,
		});
		expect(await ensureTitlePacks(EARLIER)).toEqual({
			added: 0,
			created: [],
			parked: 0,
		});
		const { name } = await stepOf(legendStepKey(SEASON, 2));
		expect(name).toBe("Help destroy Legend II · Test Two");
		const title = await StoreItemModel.findOne({
			titleKey: "event.legend.1.2",
		}).lean();
		expect(title?.name).toBe("Title: Legend II · Test Two");
		expect(
			await ChallengeModel.countDocuments({
				stepKey: legendStepKey(SEASON, 3),
			})
		).toBe(0);

		// It wakes: its contract joins the pack that is there.
		const later = await ensureTitlePacks(daysAfter(EARLIER, 25));
		expect(later).toEqual({ added: 1, created: [], parked: 0 });
		expect(await ChallengeSetModel.countDocuments({})).toBe(2);
	});

	test("a contract with the old text gets the new one; staff's text stays", async () => {
		await roster();
		await ensureTitlePacks();
		const [first, second] = [1, 2].map((slot) => legendStepKey(SEASON, slot));
		const { description } = await stepOf(first ?? "");
		expect(description).toContain("Legend Egg");
		await ChallengeModel.updateOne(
			{ stepKey: first },
			{ $set: { description: OLD_LEGEND_TEXT } }
		);
		await ChallengeModel.updateOne(
			{ stepKey: second },
			{ $set: { description: "By staff" } }
		);
		await ensureTitlePacks();
		expect((await stepOf(first ?? "")).description).toBe(description);
		expect((await stepOf(second ?? "")).description).toBe("By staff");
	});

	test("each has its own picture; staff's picture stays", async () => {
		await roster();
		await ensureTitlePacks();
		const pictures = async () =>
			Object.fromEntries(
				(await ChallengeSetModel.find({}).lean()).map((set) => [
					set.seasonKey,
					set.image,
				])
			);
		const own = {
			"legends-s1": "/art/challenges/legends-s1.webp",
			"special-robots": "/art/challenges/special-robots.webp",
		};
		expect(await pictures()).toEqual(own);
		await ChallengeSetModel.updateMany({}, { $set: { image: "" } });
		await ensureTitlePacks();
		expect(await pictures()).toEqual(own);
		const staff = "/uploads/staff.webp";
		await ChallengeSetModel.updateMany({}, { $set: { image: staff } });
		await ensureTitlePacks();
		expect(await pictures()).toEqual({
			"legends-s1": staff,
			"special-robots": staff,
		});
	});

	test("without a roster there is only the robots pack", async () => {
		expect((await ensureTitlePacks()).created).toEqual(["special-robots"]);
	});

	test("a newer roster hides the older pack; staff's switch stays", async () => {
		await roster();
		await ensureTitlePacks();
		await ChallengeSetModel.updateOne(
			{ seasonKey: "special-robots" },
			{ $set: { enabled: false } }
		);
		await roster(2);
		expect(await ensureTitlePacks()).toMatchObject({
			created: ["legends-s2"],
			parked: 1,
		});
		const on = await ChallengeSetModel.distinct("seasonKey", { enabled: true });
		expect(on).toEqual(["legends-s2"]);
	});
});

describe("the titles", () => {
	test("are paid once, also when the payout runs again", async () => {
		await roster();
		await openPacks();
		const userId = await join(A);
		const key = "event.legend.1.1";
		await finishStep(userId, A, legendStepKey(SEASON, 1));
		expect(await titlesOf(userId, key)).toEqual(ONE);
		await finishStep(userId, A, legendStepKey(SEASON, 1));
		expect(await titlesOf(userId, key)).toEqual(ONE);
	});

	test("one per robot kind, and one more for all three", async () => {
		await openPacks();
		const userId = await join(A);
		const [first, second, third] = SPECIAL_ROBOT_PACK.steps;
		for (const step of [first, second]) {
			// biome-ignore lint/performance/noAwaitInLoops: one contract after the other
			await finishStep(userId, A, step?.key ?? "");
			expect(await titlesOf(userId, step?.title.key ?? "")).toEqual(ONE);
		}
		expect(await titlesOf(userId, "event.robot-collector")).toEqual(NONE);
		await finishStep(userId, A, third?.key ?? "");
		expect(await titlesOf(userId, "event.robot-collector")).toEqual(ONE);
	});
});

describe("players who helped before", () => {
	test("a dry run changes nothing; a write credits each once", async () => {
		const [beaten, awake] = await roster();
		const [a, b] = [await join(A), await join(B)];
		await LegendDamageModel.insertMany([
			{ bossId: beaten, damage: 500, steamId: A, userId: a },
			{ bossId: beaten, damage: 0, steamId: B, userId: b },
			{ bossId: awake, damage: 900, steamId: B, userId: b },
		]);
		const before = { finished: 0, held: 0, helpers: 1, slot: 1, titles: 1 };
		expect(await creditLegendHelpers({ write: false })).toEqual([before]);
		expect(await ChallengeSetModel.countDocuments({})).toBe(0);
		expect(await TitleGrantModel.countDocuments({})).toBe(0);

		expect(await creditLegendHelpers({ write: true })).toEqual([before]);
		expect(await creditLegendHelpers({ write: true })).toEqual([
			{ finished: 1, held: 1, helpers: 1, slot: 1, titles: 0 },
		]);
		expect(await titlesOf(a, "event.legend.1.1")).toEqual(ONE);
		expect(await TitleGrantModel.countDocuments({})).toBe(1);
		const step = await stepOf(legendStepKey(SEASON, 1));
		expect(
			await UserChallengeModel.countDocuments({
				challengeId: step._id,
				status: "completed",
			})
		).toBe(1);
	});
});

describe("the legends servers get", () => {
	const slots = (list: readonly { slot: number }[] | undefined) =>
		(list ?? []).map((legend) => legend.slot).sort();
	const ALL = NAMES.map((_, i) => i + 1);

	test("a beaten one is not awake, but an egg can hatch it at full health", async () => {
		const [beaten, awake] = await roster(SEASON, EARLIER);
		const now = await gameLegends(EARLIER);
		expect(now.legends.map((legend) => legend.id)).toEqual([String(awake)]);
		// Beaten, awake and asleep.
		expect(slots(now.roster)).toEqual(ALL);
		expect(
			now.roster?.find((legend) => legend.id === String(beaten))
		).toMatchObject({ escort: null, health: 1_000_000, phase: "armour" });
	});

	test("all of them for the eggs with every one beaten, and after the event", async () => {
		await roster(SEASON, EARLIER);
		const after = await gameLegends(daysAfter(EARLIER, 40));
		expect(after.legends).toEqual([]);
		expect(slots(after.roster)).toEqual(ALL);

		await LegendBossModel.updateMany({}, { $set: { beatenAt: EARLIER } });
		const now = await gameLegends(EARLIER);
		expect(now.legends).toEqual([]);
		expect(slots(now.roster)).toEqual(ALL);
	});
});

test("the single contracts are offered only where special robots appear", async () => {
	await ensureTitlePacks();
	const report = await seedJobs(SPECIAL_ROBOT_JOBS, "pool");
	expect(report.created).toHaveLength(SPECIAL_ROBOT_JOBS.length);
	const plain = await ContractModel.create({
		enabled: true,
		name: "Plain contract",
	});
	const contracts = await ContractModel.find({}, { _id: 1 }).lean();
	await ContractOfferModel.insertMany(
		contracts.map(({ _id }) => ({
			contractId: _id,
			expiresAt: new Date(Date.now() + DAY),
			slot: 0,
			stockedAt: new Date(),
		}))
	);
	const offered = async (tags: string[]) =>
		(await contractOffers(new Date(), true, tags)).offers.map((o) => o.name);
	const all = SPECIAL_ROBOT_JOBS.length + 1;
	expect(await offered(["mvm"])).toHaveLength(all);
	expect(await offered(["x1000"])).toHaveLength(all);
	expect(await offered([])).toHaveLength(all);
	expect(await offered(["Jailbreak"])).toEqual([plain.name]);

	const robots = contracts.find((c) => String(c._id) !== String(plain._id));
	const detail = (tags: string[]) =>
		contractOfferDetail(String(robots?._id), new Date(), true, tags);
	expect((await detail(["mvm"]))?.tasks).toHaveLength(1);
	expect(await detail(["Jailbreak"])).toBeNull();
	expect(SPECIAL_ROBOT_MODULES).toHaveLength(3);
});
