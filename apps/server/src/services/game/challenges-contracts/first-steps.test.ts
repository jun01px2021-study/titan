// The First steps of a new player (titantf/titan#2089) through the real game
// API: they start with the first join of a Steam account, each step pays once,
// the last one waits for the next day, and nobody else gets them.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	CONTRACTS_CONFIG_KEY,
	ContractsConfigModel,
	GamePresenceModel,
	InventoryItemModel,
	LawModuleModel,
	mongoose,
	ProfileModel,
	SERVERS_CONFIG_KEY,
	ServersConfigModel,
	StoreItemModel,
	UserChallengeModel,
	WelcomeBoostModel,
} from "@hype/db";
import { ChallengesSectionSchema } from "@hype/game-contract";

import type { App } from "../../../app";
import { startLiveSets } from "../../challenges/auto-start";
import {
	ensureFirstStepsPack,
	FIRST_STEPS,
	FIRST_STEPS_KEY,
} from "../../challenges/first-steps-pack";
import { buildHub } from "../../challenges/hub";
import { ensureModeModules } from "../../challenges/mode-modules";
import { FIRST_STEPS_TRAIL_ID } from "../../inventory/first-steps-item";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { clearCatalogCache } from "./challenge-catalog";

const A = "76561198000004321";
const B = "76561198000000001";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupGameTests([
		"Challenge",
		"ChallengeReward",
		"ChallengeSet",
		"ChallengeUserState",
		"InventoryItem",
		"LawModule",
		"StoreItem",
		"UserChallenge",
		"WelcomeBoost",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	clearCatalogCache();
	sim = await createSimServer(app);
	await StoreItemModel.insertMany([
		{ legacyId: 2302, name: "XP", quality: "Legendary", type: "Display" },
		{ legacyId: 2303, name: "Gems", quality: "Mythic", type: "Display" },
		{ legacyId: 2517, name: "Chest", quality: "Epic", type: "Miscellaneous" },
	]);
	await LawModuleModel.insertMany([{ code: "kill" }, { code: "play_wave" }]);
	await ensureModeModules();
}, 60_000);

const makePack = () => ensureFirstStepsPack(new Date(Date.now() - DAY));

const boostOn = () =>
	ServersConfigModel.updateOne(
		{ key: SERVERS_CONFIG_KEY },
		{ $set: { welcomeBoost: { enabled: true } } },
		{ upsert: true }
	);

/**
 * Joins nine minutes ago, so nine minutes of play can be reported: a new
 * server may not send what is ten minutes older than itself.
 */
async function join(steamId: string, secondsAgo = 560) {
	sim.connect(steamId, undefined, sim.now() - secondsAgo);
	const { responses, results } = await sim.flush();
	expect([...results.values()].map((r) => r.status)).toEqual(["applied"]);
	const profile = await ProfileModel.findOne({ steamId }).lean();
	return {
		text: (
			responses[0]?.body?.notices.find((n) => n.kind === "economy.welcomeBoost")
				?.data as { text: string } | undefined
		)?.text,
		userId: profile?.userId as mongoose.Types.ObjectId,
	};
}

/** The rows of the player, in the order of the steps. */
async function rowsOf(steamId: string) {
	const [rows, steps] = await Promise.all([
		UserChallengeModel.find({ steamId }).lean(),
		ChallengeModel.find({}).sort({ position: 1 }).lean(),
	]);
	return steps.flatMap(
		(step) =>
			rows.find((row) => String(row.challengeId) === String(step._id)) ?? []
	);
}

/**
 * Points of one step, reported for the play until `endedAgo` seconds ago that
 * was not reported yet: more minutes than were played do not count.
 */
async function count(
	steamId: string,
	step: number,
	points: number,
	{ endedAgo = 0, goal = "" } = {}
) {
	const row = (await rowsOf(steamId))[step];
	sim.counter(steamId, `challenge:${String(row?._id)}${goal}`, points);
	const now = sim.now();
	sim.flushCounters(steamId, { from: now - 540, to: now - endedAgo });
	await sim.flush({ duplicate: true });
}

const statuses = async (steamId: string) =>
	(await rowsOf(steamId)).map((row) => row.status);

async function itemsOf(steamId: string, legacyId: number) {
	const item = await StoreItemModel.findOne({ legacyId }, { _id: 1 }).lean();
	return await InventoryItemModel.countDocuments({
		itemId: item?._id,
		steamId,
	});
}

const gemsOf = async (steamId: string) =>
	(await ProfileModel.findOne({ steamId }, { gems: 1 }).lean())?.gems ?? 0;

async function section(steamId: string) {
	const { body } = await sim.snapshot(steamId, { sections: ["challenges"] });
	const sections = body?.sections as Record<string, unknown> | undefined;
	return ChallengesSectionSchema.parse(sections?.challenges).items;
}

describe("the pack", () => {
	test("swaps the old share card for the group's own picture", async () => {
		await ChallengeCategoryModel.create([
			{
				banner: "/og/sections/contracts.webp",
				enabled: true,
				name: "New players",
			},
		]);
		await makePack();
		const group = () =>
			ChallengeCategoryModel.findOne({ name: "New players" }).lean();
		expect((await group())?.banner).toBe("/art/challenges/first-steps.webp");

		// A picture that staff picked stays.
		await ChallengeCategoryModel.updateOne(
			{ name: "New players" },
			{ $set: { banner: "/art/picked-by-staff.webp" } }
		);
		await makePack();
		expect((await group())?.banner).toBe("/art/picked-by-staff.webp");
	});

	test("is made once and then left to staff", async () => {
		expect(await makePack()).toMatchObject({ created: true });
		await ChallengeSetModel.updateOne(
			{ seasonKey: FIRST_STEPS_KEY },
			{ $set: { enabled: false, name: "Changed by staff" } }
		);
		expect(await makePack()).toMatchObject({ reason: "exists" });
		const set = await ChallengeSetModel.findOne({}).lean();
		expect(set).toMatchObject({
			enabled: false,
			name: "Changed by staff",
			newPlayersOnly: true,
		});
		const steps = await ChallengeModel.find({}).sort({ position: 1 }).lean();
		expect(steps.map((step) => step.name)).toEqual(
			FIRST_STEPS.map((step) => step.name)
		);
		expect(steps.map((step) => step.opensAfterHours ?? 0)).toEqual([
			0, 0, 0, 10,
		]);
		const trail = await StoreItemModel.findOne({
			legacyId: FIRST_STEPS_TRAIL_ID,
		}).lean();
		expect(trail).toMatchObject({ isTradable: false, price: 0, type: "Trail" });
	});
});

describe("who gets it", () => {
	test("a new player with the first join, in the one welcome line", async () => {
		await boostOn();
		await makePack();
		const { text } = await join(A);
		expect(text).toContain('Do "First steps" on your screen');
		expect(text).toStartWith("Welcome to Titan! You get +50％ XP for 7 days");
		expect(await statuses(A)).toEqual(new Array(4).fill("active"));
		// The next join adds nothing.
		sim.disconnect(A);
		await sim.flush();
		expect((await join(A, 0)).text).toBeUndefined();
		expect(await UserChallengeModel.countDocuments({ steamId: A })).toBe(4);
	});

	test("also when the welcome boost is off; never when the pack is off", async () => {
		await makePack();
		await join(A);
		expect(await statuses(A)).toHaveLength(4);
		await ChallengeSetModel.updateMany({}, { $set: { enabled: false } });
		await join(B);
		expect(await statuses(B)).toHaveLength(0);
	});

	test("nobody who played before, and no offer on the site", async () => {
		await boostOn();
		await makePack();
		const userId = new mongoose.Types.ObjectId();
		await ProfileModel.create({
			lastPlayedAt: new Date(Date.now() - 30 * DAY),
			name: "Player",
			steamId: B,
			userId,
		});
		await join(B);
		expect(await statuses(B)).toHaveLength(0);
		const hub = await buildHub(userId);
		const sets = hub.categories.flatMap((category) => category.sets);
		expect(sets.map((set) => set.buckets)).toEqual([[]]);
	});

	test("the auto-start job: who is in their first week, nobody else", async () => {
		const { userId } = await join(A);
		await join(B);
		await makePack();
		await WelcomeBoostModel.create({
			endsAt: new Date(Date.now() + DAY),
			kind: "new",
			pct: 50,
			startsAt: new Date(Date.now() - DAY),
			steamId: A,
			userId,
		});
		expect(await GamePresenceModel.countDocuments({ endedAt: null })).toBe(2);
		await startLiveSets();
		expect(await statuses(A)).toHaveLength(4);
		expect(await statuses(B)).toHaveLength(0);
	});
});

describe("the steps", () => {
	test("each pays once at once, over the daily reward limit too", async () => {
		await ContractsConfigModel.updateOne(
			{ key: CONTRACTS_CONFIG_KEY },
			{ $set: { challengeRewardsPerDay: 1 } },
			{ upsert: true }
		);
		await makePack();
		await join(A);
		await count(A, 0, 3);
		expect(await statuses(A)).toEqual([
			"completed",
			"active",
			"active",
			"active",
		]);
		expect(await gemsOf(A)).toBe(25);
		// Any one goal of the second step finishes it: here a wave.
		await count(A, 1, 1, { goal: ":1" });
		expect(await gemsOf(A)).toBe(75);
		await count(A, 2, 1);
		expect(await itemsOf(A, FIRST_STEPS_TRAIL_ID)).toBe(1);
		expect(await statuses(A)).toEqual([
			"completed",
			"completed",
			"completed",
			"active",
		]);
	});

	test("the last one counts from the next day on, and pays more", async () => {
		await makePack();
		const { userId } = await join(A);
		const lastStep = async () => {
			const { categories } = await buildHub(userId);
			const [set] = categories.flatMap((category) => category.sets);
			expect(set).toMatchObject({ newPlayersOnly: true, ownOrder: true });
			expect(set?.challenges[3]?.opensAfterHours).toBe(10);
			return set?.challenges[3];
		};
		expect((await lastStep())?.opensAt).toBeDefined();
		await count(A, 3, 5, { endedAgo: 270 });
		expect((await rowsOf(A))[3]).toMatchObject({
			progress: 0,
			status: "active",
		});
		await UserChallengeModel.updateMany(
			{ steamId: A },
			{ $set: { receivedAt: new Date(Date.now() - 11 * HOUR) } }
		);
		expect((await lastStep())?.opensAt).toBeUndefined();
		await count(A, 3, 5);
		expect((await rowsOf(A))[3]?.status).toBe("completed");
		expect(await itemsOf(A, 2517)).toBe(1);
		expect(await gemsOf(A)).toBe(150);
	});

	test("the game gets the place, the opening time and the pay of each", async () => {
		await makePack();
		await join(A);
		const items = (await section(A)).sort(
			(a, b) => (a.firstStep ?? 0) - (b.firstStep ?? 0)
		);
		expect(items.map((item) => item.task)).toEqual(
			FIRST_STEPS.map((step) => step.description)
		);
		expect(items.map((item) => [item.firstStep, item.firstSteps])).toEqual([
			[1, 4],
			[2, 4],
			[3, 4],
			[4, 4],
		]);
		expect(items[0]?.opensAt).toBeUndefined();
		expect(items[0]?.reward).toContain("1,000");
		expect(items[2]?.reward).toContain("First Steps");
		const [row] = await rowsOf(A);
		const received = row?.receivedAt?.getTime() ?? 0;
		expect(items[3]?.opensAt).toBe(Math.ceil((received + 10 * HOUR) / 1000));
	});
});
