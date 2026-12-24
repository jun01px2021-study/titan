// The new weekly packs (#751): what each pays, when each gets free, and that
// the pack job makes one once with a reward on every goal. Against the local
// replica set (throwaway database).
import {
	afterAll,
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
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
import {
	ensureSeasonPack,
	SEASON_PACKS,
	WEEK_11,
	WEEK_12,
	WEEK_13,
	WEEK_14,
	WEEK_15,
} from "./season-pack";

setDefaultTimeout(60_000);

const WEEKS = [WEEK_11, WEEK_12, WEEK_13, WEEK_14, WEEK_15];
const DAY = 86_400_000;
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

test("each week has seven goals of its own name, and gets free in turn", () => {
	for (const pack of WEEKS) {
		expect(SEASON_PACKS).toContain(pack);
		expect(pack.challenges).toHaveLength(7);
		expect(new Set(pack.challenges.map((c) => c.name)).size).toBe(7);
		expect(pack.challenges.every((c) => c.rewards?.length === 1)).toBe(true);
	}
	expect(WEEK_11.gemPrice ?? 0).toBe(0);
	const free = [WEEK_12, WEEK_13, WEEK_14, WEEK_15].map(
		(p) => p.freeAt?.getTime() ?? 0
	);
	expect(free.map((at, i) => at - (free[0] ?? 0) - i * 7 * DAY)).toEqual([
		0, 0, 0, 0,
	]);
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
