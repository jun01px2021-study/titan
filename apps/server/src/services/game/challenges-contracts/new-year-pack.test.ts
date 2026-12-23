// The New Year pack (#1684) from its week of notice to its end: made ahead,
// it counts for nobody before it opens, opens by itself, takes the show
// contract only at the hourly midnights and stops at its end.
import { expect, test } from "bun:test";

import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	LawModuleModel,
	StoreItemModel,
	UserChallengeModel,
} from "@hype/db";
import {
	ChallengeCatalogSchema,
	ChallengesSectionSchema,
} from "@hype/game-contract";

import { startLiveSets } from "../../challenges/auto-start";
import { buildHub } from "../../challenges/hub";
import { NEWYEAR_SHOW } from "../../challenges/mode-modules";
import { isNewYearShowTime } from "../../challenges/newyear-show";
import {
	ensureSeasonPack,
	NEW_YEAR_2027,
	type SeasonPack,
} from "../../challenges/season-pack";
import { clearCatalogCache } from "./challenge-catalog";
import {
	A,
	counters,
	DAY,
	join,
	resultOf,
	sectionOf,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";

setupSuite();

const KEY = { seasonKey: NEW_YEAR_2027.key };
const inDays = (days: number) => new Date(Date.now() + days * DAY);

/** The pack around today, so the tests hold on any date. */
const packAt = (starts: number, ends: number): SeasonPack => ({
	...NEW_YEAR_2027,
	expiresAt: inDays(ends),
	unlockAt: inDays(starts),
});

async function seedCatalog() {
	const codes = [...new Set(NEW_YEAR_2027.challenges.map((c) => c.module))];
	await LawModuleModel.insertMany(codes.map((code) => ({ code })));
	await StoreItemModel.insertMany(
		(NEW_YEAR_2027.rewards ?? []).map(({ itemLegacyId }) => ({
			legacyId: itemLegacyId,
			name: `item ${itemLegacyId}`,
		}))
	);
}

/** Moves the made pack in time, as the clock would. */
async function moveTo(starts: number, ends: number) {
	const set = await ChallengeSetModel.findOneAndUpdate(KEY, {
		$set: { expiresAt: inDays(ends), unlockAt: inDays(starts) },
	}).lean();
	await ChallengeModel.updateMany(
		{ setId: set?._id },
		{ $set: { unlockAt: inDays(starts) } }
	);
}

const items = async () => {
	const snap = await suite.sim.snapshot(A, { sections: ["challenges"] });
	return ChallengesSectionSchema.parse(sectionOf(snap, "challenges")).items;
};

const catalogSets = async () => {
	clearCatalogCache();
	const res = await suite.sim.request("GET", "/challenges/catalog");
	return ChallengeCatalogSchema.parse(await res.json()).sets;
};

test("made once with its dates, six contracts and the finish reward", async () => {
	await seedCatalog();
	const before = new Date("2026-12-24T00:00:00Z");
	expect(await ensureSeasonPack(NEW_YEAR_2027, before)).toMatchObject({
		created: true,
	});
	expect(await ensureSeasonPack(NEW_YEAR_2027, before)).toMatchObject({
		reason: "exists",
	});
	const set = await ChallengeSetModel.findOne(KEY).lean();
	expect(set).toMatchObject({
		enabled: true,
		// 31 December 00:00 to the end of 2 January, Singapore (UTC+8).
		expiresAt: new Date("2027-01-02T16:00:00Z"),
		image: NEW_YEAR_2027.image,
		unlockAt: new Date("2026-12-30T16:00:00Z"),
	});
	expect(await ChallengeModel.countDocuments({ setId: set?._id })).toBe(6);
	expect(
		await ChallengeSetRewardModel.countDocuments({ setId: set?._id })
	).toBe(NEW_YEAR_2027.rewards?.length ?? 0);
});

test("a run after 2 January makes nothing", async () => {
	await seedCatalog();
	expect(
		await ensureSeasonPack(NEW_YEAR_2027, new Date("2027-01-02T16:00:00Z"))
	).toMatchObject({ created: false, reason: "ended" });
});

test("shown a week ahead, counts from its start to its end", async () => {
	await seedCatalog();
	await ensureSeasonPack(packAt(2, 5));
	const userId = await join(A);

	// Two days before: a countdown everywhere, progress nowhere.
	await startLiveSets();
	expect(await items()).toEqual([]);
	expect((await catalogSets())[0]?.unlockAt).toBeGreaterThan(suite.sim.now());
	const [soon] = (await buildHub(userId)).categories.flatMap((c) => c.sets);
	expect(soon).toMatchObject({ buckets: [], expired: false });
	expect(soon?.challenges.map((c) => c.locked)).toEqual(
		NEW_YEAR_2027.challenges.map(() => true)
	);

	// It opens by itself.
	await moveTo(-1, 2);
	await startLiveSets();
	const open = await items();
	expect(open.map((i) => i.module).sort()).toEqual(
		NEW_YEAR_2027.challenges.map((c) => c.module).sort()
	);
	expect((await catalogSets())[0]?.unlockAt).toBeUndefined();
	const kill = open.find((i) => i.module === "kill")?.id ?? "";
	counters(A, { [`challenge:${kill}`]: 7 });
	await suite.sim.flush();

	// It closes by itself; what was earned stays.
	await moveTo(-4, -1);
	expect(await items()).toEqual([]);
	const late = counters(A, { [`challenge:${kill}`]: 5 });
	const flush = await suite.sim.flush();
	expect(
		resultOf<{ ignored: string[] }>(flush.results.get(late)).ignored
	).toEqual([`challenge:${kill}`]);
	expect((await UserChallengeModel.findById(kill).lean())?.progress).toBe(7);
});

test("the show contract counts at the hourly midnights only", async () => {
	await seedCatalog();
	await ensureSeasonPack(packAt(-1, 2), inDays(-1));
	await join(A);
	await startLiveSets();
	const show = (await items()).find((i) => i.module === NEWYEAR_SHOW);
	expect(show).toMatchObject({ goal: 1, progress: 0 });
	const id = show?.id ?? "";

	const at = new Date(suite.sim.now() * 1000);
	const event = counters(A, { [`challenge:${id}`]: 1 });
	const flush = await suite.sim.flush();
	// The API reads the real clock: on New Year's Eve itself this may count.
	const counts = isNewYearShowTime(at);
	expect(
		resultOf<{ ignored: string[] }>(flush.results.get(event)).ignored
	).toEqual(counts ? [] : [`challenge:${id}`]);
	expect((await UserChallengeModel.findById(id).lean())?.progress).toBe(
		counts ? 1 : 0
	);
});

test("only season packs show ahead, and only a week ahead", async () => {
	await seedCatalog();
	await ensureSeasonPack(packAt(8, 11));
	const category = await ChallengeCategoryModel.create({ name: "Staff" });
	await ChallengeSetModel.create({
		categoryId: category._id,
		enabled: true,
		name: "Surprise",
		unlockAt: inDays(2),
	});
	const userId = await join(A);
	const hub = await buildHub(userId);
	expect(hub.categories.flatMap((c) => c.sets)).toEqual([]);
	expect((await catalogSets()).filter((s) => s.unlockAt)).toEqual([]);
});
