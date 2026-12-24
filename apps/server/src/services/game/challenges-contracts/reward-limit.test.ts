// The limit on challenge rewards per player, day and week (#219): under, at
// and over it, two completions at once, a retried event, the reset, no limit,
// and a limit changed in the middle of the day.
//
// Most tests complete a challenge with `runSiteAction`: the real transaction
// and reward kernel, with a clock the test sets. NOW is a Wednesday.
import { describe, expect, test } from "bun:test";

import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	CONTRACTS_CONFIG_KEY,
	ContractsConfigModel,
	mongoose,
	ProfileModel,
	UserChallengeModel,
} from "@hype/db";
import { ChallengesSectionSchema } from "@hype/game-contract";

import { runSiteAction } from "../core/site-ctx";
import { type CompletableRow, completeChallenge } from "./challenges";
import {
	A,
	B,
	counters,
	credits,
	DAY,
	dataOf,
	type Id,
	join,
	sectionOf,
	seedChallenges,
	seedModules,
	seedStore,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";
import { type FullLimit, rewardAllowance } from "./reward-limit";
import type { NoticeReward } from "./rewards";

setupSuite();

const NOW = new Date("2026-06-10T12:00:00.000Z");
const MIDNIGHT = new Date("2026-06-11T00:00:00.000Z");
const NEXT_WEEK = new Date("2026-06-15T00:00:00.000Z");
/** What every seeded challenge pays: $5. */
const PAY = 500;

async function setLimits(perDay: number | null, perWeek: number | null = null) {
	await ContractsConfigModel.updateOne(
		{ key: CONTRACTS_CONFIG_KEY },
		{
			$set: {
				...(perDay !== null && { challengeRewardsPerDay: perDay }),
				...(perWeek !== null && { challengeRewardsPerWeek: perWeek }),
			},
			$unset: {
				...(perDay === null && { challengeRewardsPerDay: 1 }),
				...(perWeek === null && { challengeRewardsPerWeek: 1 }),
			},
		},
		{ upsert: true }
	);
}

/** `count` active challenges of player A, each paying $5; the last can be free. */
async function seedPaid(
	userId: Id,
	count: number,
	options: { bonus?: boolean; lastPaysNothing?: boolean } = {}
): Promise<CompletableRow[]> {
	const store = await seedStore();
	const { kill } = await seedModules();
	const category = await ChallengeCategoryModel.create({ name: "Limits" });
	const set = await ChallengeSetModel.create({
		categoryId: category._id,
		enabled: true,
		name: "Limit Pack",
		rewardRequirement: options.bonus ? 0 : -1,
		unlockAt: new Date(Date.now() - DAY),
	});
	const challenges = await ChallengeModel.insertMany(
		Array.from({ length: count }, (_, i) => ({
			lawModuleId: kill,
			name: `Limit ${i + 1}`,
			points: 10,
			setId: set._id,
			unlockAt: new Date(Date.now() - DAY),
		}))
	);
	const paying = options.lastPaysNothing ? challenges.slice(0, -1) : challenges;
	await ChallengeRewardModel.insertMany(
		paying.map((challenge) => ({
			challengeId: challenge._id,
			itemId: store.get(2301),
			quantity: 5,
		}))
	);
	if (options.bonus) {
		await ChallengeSetRewardModel.create({
			itemId: store.get(2303),
			quantity: 25,
			setId: set._id,
		});
	}
	const rows = await UserChallengeModel.insertMany(
		challenges.map((challenge) => ({
			challengeId: challenge._id,
			setId: set._id,
			steamId: A,
			userId,
		}))
	);
	return rows.map((row, i) => {
		const challenge = challenges[i];
		if (!challenge) {
			throw new Error("no challenge");
		}
		return {
			challenge: {
				_id: challenge._id as Id,
				name: challenge.name,
				points: 10,
			},
			row: { _id: row._id as Id },
			set: { _id: set._id as Id, name: set.name },
		};
	});
}

/** Completes the challenges in one transaction, as one event does. */
async function complete(userId: Id, entries: CompletableRow[], now = NOW) {
	await runSiteAction(
		{
			ledgerRef: { id: userId, type: "UserChallenge" },
			now,
			type: "test.challenges",
			userId,
		},
		async (ctx) => {
			for (const entry of entries) {
				// biome-ignore lint/performance/noAwaitInLoops: one completion at a time, inside the event's transaction
				await completeChallenge(ctx, userId, entry);
			}
		}
	);
}

/** Per challenge: "paid", the limit that stopped it, or "none". */
async function outcomes(entries: CompletableRow[]): Promise<string[]> {
	const rows = await UserChallengeModel.find({
		_id: { $in: entries.map((entry) => entry.row._id) },
	}).lean();
	return entries.map(({ row }) => {
		const doc = rows.find((other) => String(other._id) === String(row._id));
		expect(doc?.status).toBe("completed");
		expect(Boolean(doc?.rewardedAt && doc.rewardLimited)).toBe(false);
		return doc?.rewardedAt ? "paid" : (doc?.rewardLimited ?? "none");
	});
}

describe("challenge reward limit", () => {
	test("under and at the limit pays; over it is completed and not paid", async () => {
		const userId = await join(A);
		const entries = await seedPaid(userId, 4);
		await setLimits(2);
		await complete(userId, entries.slice(0, 1));
		expect(await credits(A)).toBe(PAY);
		await complete(userId, entries.slice(1, 2));
		expect(await credits(A)).toBe(2 * PAY);
		await complete(userId, entries.slice(2, 3));
		expect(await outcomes(entries.slice(0, 3))).toEqual([
			"paid",
			"paid",
			"day",
		]);
		expect(await credits(A)).toBe(2 * PAY);
		expect(await rewardAllowance(userId, NOW)).toEqual({
			day: { limit: 2, resetsAt: MIDNIGHT.toISOString(), used: 2 },
			week: null,
		});
	});

	test("the limit is of one player", async () => {
		const first = await join(A);
		const second = await join(B);
		const entries = await seedPaid(first, 1);
		const [entry] = entries;
		const other = await UserChallengeModel.create({
			challengeId: entry?.challenge._id,
			setId: entry?.set._id,
			steamId: B,
			userId: second,
		});
		await setLimits(1);
		await complete(first, entries);
		await complete(
			second,
			entries.map((own) => ({ ...own, row: { _id: other._id as Id } }))
		);
		expect(await credits(A)).toBe(PAY);
		expect(await credits(B)).toBe(PAY);
	});

	test("two at once never both take the last place", async () => {
		const userId = await join(A);
		const entries = await seedPaid(userId, 3);
		await setLimits(2);
		await complete(userId, entries.slice(0, 1));
		await Promise.all([
			complete(userId, entries.slice(1, 2)),
			complete(userId, entries.slice(2, 3)),
		]);
		expect((await outcomes(entries.slice(1))).sort()).toEqual(["day", "paid"]);
		expect(await credits(A)).toBe(2 * PAY);
	});

	test("two in one event: the second is over the limit", async () => {
		const userId = await join(A);
		const entries = await seedPaid(userId, 2);
		await setLimits(1);
		await complete(userId, entries);
		expect(await outcomes(entries)).toEqual(["paid", "day"]);
		expect(await credits(A)).toBe(PAY);
	});

	test("completing again never pays or counts twice", async () => {
		const userId = await join(A);
		const entries = await seedPaid(userId, 2);
		await setLimits(1);
		await complete(userId, entries);
		// Also not after the limit is gone, and not on the next day.
		await setLimits(null);
		await complete(userId, entries);
		await complete(userId, entries, new Date(NOW.getTime() + DAY));
		expect(await outcomes(entries)).toEqual(["paid", "day"]);
		expect(await credits(A)).toBe(PAY);
	});

	test("the day starts again at 00:00 UTC, the week on Monday", async () => {
		const userId = await join(A);
		const entries = await seedPaid(userId, 6);
		await setLimits(1, 2);
		const at = (date: Date, offset = 0) => new Date(date.getTime() + offset);
		// Wednesday: one, then the last moment of the day is still full.
		await complete(userId, entries.slice(0, 1));
		await complete(userId, entries.slice(1, 2), at(MIDNIGHT, -1));
		// Thursday: the second of the week. Friday: the week is full.
		await complete(userId, entries.slice(2, 3), MIDNIGHT);
		await complete(userId, entries.slice(3, 4), at(MIDNIGHT, DAY));
		await complete(userId, entries.slice(4, 5), at(NEXT_WEEK, -1));
		await complete(userId, entries.slice(5, 6), NEXT_WEEK);
		expect(await outcomes(entries)).toEqual([
			"paid",
			"day",
			"paid",
			"week",
			"week",
			"paid",
		]);
		expect(await credits(A)).toBe(3 * PAY);
	});

	test("no limit set: everything pays and the game gets no numbers", async () => {
		const userId = await join(A);
		const entries = await seedPaid(userId, 5);
		await complete(userId, entries);
		expect(new Set(await outcomes(entries))).toEqual(new Set(["paid"]));
		expect(await credits(A)).toBe(5 * PAY);
		expect(await rewardAllowance(userId, NOW)).toBeNull();
		const snap = await suite.sim.snapshot(A, { sections: ["challenges"] });
		const section = ChallengesSectionSchema.parse(
			sectionOf(snap, "challenges")
		);
		expect(section.rewardLimit).toBeUndefined();
	});

	test("a limit changed in the middle of the day counts what was paid before it", async () => {
		const userId = await join(A);
		const entries = await seedPaid(userId, 6);
		await complete(userId, entries.slice(0, 2));
		// Set below what was paid: nothing is taken back, nothing more is paid.
		await setLimits(1);
		await complete(userId, entries.slice(2, 3));
		expect(await credits(A)).toBe(2 * PAY);
		// Raised: one more place. The unpaid one is not paid later.
		await setLimits(3);
		await complete(userId, entries.slice(3, 5));
		expect(await credits(A)).toBe(3 * PAY);
		// Taken away.
		await setLimits(null);
		await complete(userId, entries.slice(5));
		expect(await outcomes(entries)).toEqual([
			"paid",
			"paid",
			"day",
			"paid",
			"day",
			"paid",
		]);
		expect(await credits(A)).toBe(4 * PAY);
	});

	test("a challenge without rewards takes no place", async () => {
		const userId = await join(A);
		const entries = await seedPaid(userId, 2, { lastPaysNothing: true });
		await setLimits(1);
		await complete(userId, entries.slice(1));
		await complete(userId, entries.slice(0, 1));
		expect(await outcomes(entries)).toEqual(["paid", "none"]);
	});

	test("the bonus of a pack is not part of the limit", async () => {
		const userId = await join(A);
		const entries = await seedPaid(userId, 2, { bonus: true });
		await setLimits(1);
		await complete(userId, entries);
		expect(await outcomes(entries)).toEqual(["paid", "day"]);
		const profile = await ProfileModel.findOne({ userId }).lean();
		expect(profile?.gems).toBe(25);
	});
});

describe("challenge reward limit in game", () => {
	interface Completed {
		limited?: FullLimit;
		rewards: NoticeReward[];
	}

	test("a retried event pays and counts once; the section shows the place", async () => {
		const userId = await join(A);
		const { u1 } = await seedChallenges(userId, A);
		await setLimits(3, 5);
		const id = counters(A, { [`challenge:${u1}`]: 50 });
		await suite.sim.flush({ dropResponse: true });
		const again = await suite.sim.flush({ concurrent: 2 });
		expect(again.results.get(id)?.status).toBe("duplicate");
		expect(await credits(A)).toBe(PAY);
		const snap = await suite.sim.snapshot(A, { sections: ["challenges"] });
		const section = ChallengesSectionSchema.parse(
			sectionOf(snap, "challenges")
		);
		expect(section.rewardLimit).toMatchObject({
			dayLimit: 3,
			dayUsed: 1,
			weekLimit: 5,
			weekUsed: 1,
		});
	});

	test("over the limit the notice says which limit and when it opens", async () => {
		const userId = await join(A);
		const { u1 } = await seedChallenges(userId, A);
		// Paid earlier today, from a pack that is gone.
		await UserChallengeModel.create({
			challengeId: new mongoose.Types.ObjectId(),
			rewardedAt: new Date(),
			setId: new mongoose.Types.ObjectId(),
			status: "completed",
			steamId: A,
			userId,
		});
		await setLimits(1);
		const id = counters(A, { [`challenge:${u1}`]: 50 });
		const out = await suite.sim.flush();
		expect(out.results.get(id)?.status).toBe("applied");
		const notice = dataOf<Completed>(
			out.responses[0]?.body?.notices.find(
				(n) => n.kind === "challenges.completed"
			)
		);
		expect(notice.rewards).toEqual([]);
		expect(notice.limited).toMatchObject({ limit: 1, span: "day" });
		expect(notice.limited?.resetsAt).toBeGreaterThan(Date.now() / 1000);
		expect(await credits(A)).toBe(0);
	});
});
