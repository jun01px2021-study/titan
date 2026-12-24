// The weekly packs (#751, #1908): what each pays, when each gets free, that a
// new week is not an old one again, and that the pack job makes one once with a
// reward on every goal. The rules read WEEKLY_PACKS, so a new month needs no
// change here. Against the local replica set (throwaway database).
import {
	afterAll,
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	LawModuleModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { ensureSeasonPack, SEASON_PACKS } from "./season-pack";
import { WEEK_12, WEEKLY_PACKS } from "./weekly-packs";

setDefaultTimeout(60_000);

/** The number and the date the weeks count on from; Week 11 has no date. */
const FIRST_WEEK = 11;
const WEEK_12_FREE = Date.UTC(2026, 11, 31);
const WEEK_MS = 7 * 86_400_000;
/** A mix of goals may come back after this many weeks. */
const MIX_WEEKS = 8;
const FEWEST_KINDS = 5;
const MOST_WAVE_GOALS = 2;
const WAVE_CODES = ["play_wave", "win_wave"];
const PUBLIC = join(import.meta.dir, "../../../../web/public");
const CREDITS = readFileSync(join(PUBLIC, "art/challenges/CREDITS.md"), "utf8");
const NOW = new Date("2026-12-24T06:00:00Z");

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await Promise.all(
		Object.values(mongoose.models).map((m) =>
			m.createCollection().then(() => m.syncIndexes())
		)
	);
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await Promise.all(
		Object.values(mongoose.models).map((m) => m.collection.deleteMany({}))
	);
});

/** The kinds of goals of a week, in one order. */
const mixOf = (pack: (typeof WEEKLY_PACKS)[number]) =>
	[...new Set(pack.challenges.map((c) => c.module))].sort().join(" ");

test("the weeks follow on: one number, one theme and one Thursday each", () => {
	expect(WEEKLY_PACKS.length).toBeGreaterThan(0);
	const themes = new Set<string>();
	for (const [i, pack] of WEEKLY_PACKS.entries()) {
		const start = `Week ${FIRST_WEEK + i}: `;
		expect(pack.key).toBe(`week-${FIRST_WEEK + i}`);
		expect(pack.name).toStartWith(start);
		themes.add(pack.name.slice(start.length).toLowerCase());
		expect([pack.name, pack.freeAt?.getTime(), pack.gemPrice]).toEqual(
			i === 0
				? [pack.name, undefined, undefined]
				: [pack.name, WEEK_12_FREE + (i - 1) * WEEK_MS, 500]
		);
	}
	expect(themes.size).toBe(WEEKLY_PACKS.length);
});

test("each week has seven goals of its own name that each pay", () => {
	for (const pack of WEEKLY_PACKS) {
		expect(SEASON_PACKS).toContain(pack);
		expect(pack.challenges).toHaveLength(7);
		expect(pack.challenges.every((c) => c.rewards?.length === 1)).toBe(true);
	}
	const names = WEEKLY_PACKS.flatMap((p) => p.challenges.map((c) => c.name));
	expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
});

test("a week mixes its goals, and not like one of the eight before it", () => {
	const mixes = WEEKLY_PACKS.map(mixOf);
	for (const [i, pack] of WEEKLY_PACKS.entries()) {
		const codes = pack.challenges.map((c) => c.module);
		const kinds = new Set(codes).size;
		const waves = codes.filter((code) => WAVE_CODES.includes(code)).length;
		expect([pack.name, kinds >= FEWEST_KINDS]).toEqual([pack.name, true]);
		expect([pack.name, waves <= MOST_WAVE_GOALS]).toEqual([pack.name, true]);
		expect(mixes.slice(Math.max(0, i - MIX_WEEKS), i)).not.toContain(
			mixes[i] ?? ""
		);
	}
});

test("each week has its own picture, with its credit", () => {
	for (const { image, key } of WEEKLY_PACKS) {
		expect(image).toBe(`/art/challenges/weekly/${key}.webp`);
		expect([key, existsSync(join(PUBLIC, image ?? ""))]).toEqual([key, true]);
		expect(CREDITS).toContain(`\`weekly/${key}.webp\``);
	}
});

test("the job makes a week once, with its price and a reward per goal", async () => {
	await LawModuleModel.insertMany(
		[...new Set(WEEK_12.challenges.map((c) => c.module))].map((code) => ({
			code,
		}))
	);
	const items = await StoreItemModel.insertMany([
		{ legacyId: 2302, name: "XP" },
		{ legacyId: 2303, name: "Gems" },
	]);
	expect(await ensureSeasonPack(WEEK_12, NOW)).toMatchObject({ created: true });
	expect(await ensureSeasonPack(WEEK_12, NOW)).toMatchObject({
		reason: "exists",
	});

	const set = await ChallengeSetModel.findOne({
		seasonKey: WEEK_12.key,
	}).lean();
	expect(set).toMatchObject({
		enabled: true,
		freeAt: new Date("2026-12-31T00:00:00Z"),
		gemPrice: 500,
		image: "/art/challenges/weekly/week-12.webp",
		name: "Week 12: Field Hospital",
	});
	const goals = await ChallengeModel.find({ setId: set?._id }).lean();
	expect(goals).toHaveLength(7);
	const rewards = await ChallengeRewardModel.find().lean();
	expect(new Set(rewards.map((r) => String(r.challengeId)))).toEqual(
		new Set(goals.map((g) => String(g._id)))
	);
	const [xp, gems] = items.map((i) => String(i._id));
	expect(
		rewards.every((r) => String(r.itemId) === xp && r.quantity === 15_000)
	).toBe(true);
	const [bonus] = await ChallengeSetRewardModel.find({
		setId: set?._id,
	}).lean();
	expect(String(bonus?.itemId)).toBe(gems ?? "");
	expect(bonus?.quantity).toBe(1000);
});
