// Challenges with several objectives (titantf/titan#248): completion by all or
// any one, progress per objective, a reward paid once, and challenges with one
// module that work as before. Shared setup in challenges-contracts.fixtures.ts.
import { describe, expect, test } from "bun:test";

import {
	type ChallengeCompletion,
	MAX_CHALLENGE_OBJECTIVES,
} from "@hype/contracts/challenges";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	UserChallengeModel,
} from "@hype/db";
import {
	ChallengesSectionSchema,
	MAX_GAME_CHALLENGE_OBJECTIVES,
} from "@hype/game-contract";

import { buildHub } from "../../challenges/hub";
import { isHotPath } from "../core/hot-values";
import { createSimServer } from "../testing/sim";
import {
	A,
	counters,
	credits,
	DAY,
	type Id,
	join,
	resultOf,
	sectionOf,
	seedChallenges,
	seedModules,
	seedStore,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";

setupSuite();

/** 3 scout kills and 100 damage, worth 500 credits, held by `userId`. */
async function seedObjectives(userId: Id, completion: ChallengeCompletion) {
	const store = await seedStore();
	const modules = await seedModules();
	const category = await ChallengeCategoryModel.create({ name: "Combat" });
	const unlockAt = new Date(Date.now() - DAY);
	const set = await ChallengeSetModel.create({
		categoryId: category._id,
		enabled: true,
		name: "Mixed Pack",
		// No bonus for the set: only the challenge pays here.
		rewardRequirement: -1,
		unlockAt,
	});
	const challenge = await ChallengeModel.create({
		completion,
		name: "Mixed",
		objectives: [
			{
				lawModuleId: modules.kill,
				name: "Scout kills",
				parameters: "scout!SELF",
				points: 3,
			},
			{ lawModuleId: modules.damage, name: "Damage", points: 100 },
		],
		points: completion === "any" ? 1 : 2,
		setId: set._id,
		unlockAt,
	});
	await ChallengeRewardModel.create({
		challengeId: challenge._id,
		itemId: store.get(2301),
		quantity: 5,
	});
	const row = await UserChallengeModel.create({
		challengeId: challenge._id,
		setId: set._id,
		steamId: A,
		userId,
	});
	return String(row._id);
}

const saved = async (id: string) =>
	await UserChallengeModel.findById(id).lean();

async function hubChallenge(userId: Id) {
	const hub = await buildHub(userId);
	return hub.categories.flatMap((c) => c.sets).flatMap((s) => s.challenges)[0];
}

describe("one module, as before", () => {
	test("the row, its section item and its reward are unchanged", async () => {
		const userId = await join(A);
		const { u1 } = await seedChallenges(userId, A);
		const snap = await suite.sim.snapshot(A, { sections: ["challenges"] });
		const [item] = ChallengesSectionSchema.parse(
			sectionOf(snap, "challenges")
		).items;
		expect(item).toMatchObject({ goal: 10, module: "kill", progress: 0 });
		expect(item && "objectives" in item).toBe(false);
		expect(item && "completion" in item).toBe(false);

		counters(A, { [`challenge:${u1}`]: 4 });
		await suite.sim.flush();
		const row = await saved(u1);
		expect(row).toMatchObject({ progress: 4, status: "active" });
		expect(row && "objectiveProgress" in row).toBe(false);

		counters(A, { [`challenge:${u1}`]: 6 });
		await suite.sim.flush({ duplicate: true });
		expect(await saved(u1)).toMatchObject({
			progress: 10,
			status: "completed",
		});
		expect(await credits(A)).toBe(500);
	});

	test("an objective key does not count for it", async () => {
		const userId = await join(A);
		const { u1 } = await seedChallenges(userId, A);
		const key = `challenge:${u1}:0`;
		const id = counters(A, { [key]: 4 });
		const out = await suite.sim.flush();
		expect(
			resultOf<{ ignored: string[] }>(out.results.get(id)).ignored
		).toEqual([key]);
		expect((await saved(u1))?.progress).toBe(0);
	});
});

describe("several objectives", () => {
	test("the section and the Campaign page list each with its progress", async () => {
		const userId = await join(A);
		const id = await seedObjectives(userId, "all");
		counters(A, { [`challenge:${id}:0`]: 2 });
		await suite.sim.flush();

		// Each name says who counts, like that of a contract with one task (#1607).
		const kills = "Scout kills (real players)";
		const damage = "Damage (real players)";
		const snap = await suite.sim.snapshot(A, { sections: ["challenges"] });
		const [item] = ChallengesSectionSchema.parse(
			sectionOf(snap, "challenges")
		).items;
		expect(item).toMatchObject({
			completion: "all",
			goal: 2,
			objectives: [
				{ goal: 3, module: "kill", name: kills, progress: 2 },
				{ goal: 100, module: "damage", name: damage, progress: 0 },
			],
			progress: 0,
		});
		expect(item?.objectives?.[0]?.filter.self?.classes).toEqual(["scout"]);
		expect(await hubChallenge(userId)).toMatchObject({
			completion: "all",
			objectives: [
				{ goal: 3, name: kills, progress: 2 },
				{ goal: 100, name: damage, progress: 0 },
			],
		});
	});

	test("all: complete only when every objective is done", async () => {
		const id = await seedObjectives(await join(A), "all");
		counters(A, { [`challenge:${id}:0`]: 9 });
		const out = await suite.sim.flush();
		const hot = out.responses[0]?.body?.hot[A];
		expect(hot?.["challenges.items.0.objectives.0.progress"]).toBe("3");
		expect(hot?.["challenges.items.0.progress"]).toBe("1");
		expect(await saved(id)).toMatchObject({
			objectiveProgress: [3, 0],
			progress: 1,
			status: "active",
		});
		expect(await credits(A)).toBe(0);

		counters(A, { [`challenge:${id}:1`]: 100 });
		await suite.sim.flush({ duplicate: true });
		expect(await saved(id)).toMatchObject({
			progress: 2,
			status: "completed",
		});
		expect(await credits(A)).toBe(500);
	});

	test("any: the first done objective completes it, the other pays nothing more", async () => {
		const id = await seedObjectives(await join(A), "any");
		counters(A, { [`challenge:${id}:0`]: 2 });
		await suite.sim.flush();
		expect((await saved(id))?.status).toBe("active");

		counters(A, { [`challenge:${id}:1`]: 100 });
		await suite.sim.flush();
		expect((await saved(id))?.status).toBe("completed");
		expect(await credits(A)).toBe(500);

		counters(A, { [`challenge:${id}:0`]: 3 });
		await suite.sim.flush();
		expect(await credits(A)).toBe(500);
	});

	for (const completion of ["all", "any"] as const) {
		test(`${completion}: two objectives done at the same moment pay once`, async () => {
			const id = await seedObjectives(await join(A), completion);
			counters(A, { [`challenge:${id}:0`]: 3, [`challenge:${id}:1`]: 100 });
			const out = await suite.sim.flush({ concurrent: 3 });
			expect(out.responses.length).toBeGreaterThan(0);
			await suite.sim.drain();
			expect((await saved(id))?.status).toBe("completed");
			expect(await credits(A)).toBe(500);
		});

		test(`${completion}: two servers that report together pay once`, async () => {
			const id = await seedObjectives(await join(A), completion);
			const other = await createSimServer(suite.app);
			other.connect(A);
			await other.drain();
			counters(A, { [`challenge:${id}:0`]: 3 });
			other.counter(A, `challenge:${id}:1`, 100);
			other.flushCounters(A);
			await Promise.all([suite.sim.flush(), other.flush()]);
			await Promise.all([suite.sim.drain(), other.drain()]);
			expect((await saved(id))?.status).toBe("completed");
			expect(await credits(A)).toBe(500);
		});
	}

	test("a key that names no objective is ignored", async () => {
		const id = await seedObjectives(await join(A), "all");
		const keys = [`challenge:${id}`, `challenge:${id}:2`, `challenge:${id}:x`];
		const event = counters(A, Object.fromEntries(keys.map((k) => [k, 1])));
		const out = await suite.sim.flush();
		const { ignored } = resultOf<{ ignored: string[] }>(out.results.get(event));
		expect([...ignored].sort()).toEqual([...keys].sort());
		expect((await saved(id))?.progress).toBe(0);
	});

	test("the plugin takes as many objectives as staff can set, as hot values", () => {
		expect(MAX_GAME_CHALLENGE_OBJECTIVES).toBe(MAX_CHALLENGE_OBJECTIVES);
		expect(isHotPath("challenges.items.0.objectives.1.progress")).toBe(true);
		expect(isHotPath("challenges.items.0.objectives.1.goal")).toBe(false);
	});
});
