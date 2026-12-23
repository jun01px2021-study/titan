// Who already got the bonus of a pack with a step on hold (#1773): they get
// the mark, so the returning step pays only the others.
import { describe, expect, test } from "bun:test";
import {
	ChallengeModel,
	ChallengeUserStateModel,
	mongoose,
	ProfileModel,
	UserChallengeModel,
} from "@hype/db";

import {
	A,
	B,
	counters,
	join,
	seedChallenges,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";
import { PAUSED_GAMEMODE } from "./game-fit";
import { gotBonus, markPaidBonuses } from "./held-bonus-marks";

setupSuite();

const SINCE = new Date("2026-12-23T19:00:00Z");
const BEFORE = new Date("2026-12-20T12:00:00Z");
const AFTER = new Date("2026-12-24T12:00:00Z");

describe("gotBonus", () => {
	const since = 100;
	const step = (at: number, held = false) => ({ at, held });
	const all = { held: 1, requirement: 0, total: 3 };

	test("all steps: a held step blocked the pack until the fix", () => {
		expect(gotBonus([step(1), step(120)], all, since)).toBe(true);
		expect(gotBonus([step(1), step(50)], all, since)).toBe(false);
		expect(gotBonus([step(1), step(2), step(3, true)], all, since)).toBe(true);
		expect(gotBonus([step(120)], all, since)).toBe(false);
	});

	test("any n steps: a held step counted until the fix", () => {
		const two = { ...all, requirement: 2 };
		expect(gotBonus([step(1), step(2, true)], two, since)).toBe(true);
		expect(gotBonus([step(1, true), step(120)], two, since)).toBe(false);
		expect(gotBonus([step(1), step(120)], two, since)).toBe(true);
	});
});

/** Alpha is done at `at`, Beta is on hold; no mark, as before the release. */
async function finishedAt(at: Date) {
	const userId = await join(A);
	const seeded = await seedChallenges(userId, A);
	const beta = await UserChallengeModel.findById(seeded.u2).lean();
	await UserChallengeModel.updateOne(
		{ _id: seeded.u1 },
		{ $set: { completedAt: at, progress: 10, status: "completed" } }
	);
	const setBeta = (filter: object) =>
		ChallengeModel.updateOne({ _id: beta?.challengeId }, { $set: { filter } });
	await setBeta({ gamemodes: { any: [PAUSED_GAMEMODE] }, v: 1 });
	return { ...seeded, giveBack: () => setBeta({ v: 1 }), userId };
}

const gemsAfterBeta = async (u2: string) => {
	counters(A, { [`challenge:${u2}`]: 1000 });
	await suite.sim.flush();
	const p = await ProfileModel.findOne({ steamId: A }, { gems: 1 }).lean();
	return p?.gems ?? 0;
};

describe("markPaidBonuses", () => {
	test("paid while the step was on hold: marked once, no second bonus", async () => {
		const { giveBack, set, u2, userId } = await finishedAt(AFTER);
		const [dry] = await markPaidBonuses(SINCE, false);
		expect(dry).toMatchObject({ finishedUnpaid: 0, toMark: 1, written: 0 });
		expect(
			await ChallengeUserStateModel.countDocuments({ bonusSetIds: set._id })
		).toBe(0);

		const [wet] = await markPaidBonuses(SINCE, true);
		expect(wet).toMatchObject({ toMark: 1, written: 1 });
		const state = await ChallengeUserStateModel.findOne({ userId }).lean();
		expect(state?.bonusSetIds.map(String)).toEqual([String(set._id)]);
		const [again] = await markPaidBonuses(SINCE, true);
		expect(again).toMatchObject({ toMark: 0, written: 0 });

		await giveBack();
		expect(await gemsAfterBeta(u2)).toBe(0);
	});

	test("blocked by the held step before the fix: the returning step pays", async () => {
		const { giveBack, u2 } = await finishedAt(BEFORE);
		const [pack] = await markPaidBonuses(SINCE, true);
		expect(pack).toMatchObject({ finishedUnpaid: 1, toMark: 0, written: 0 });
		await giveBack();
		expect(await gemsAfterBeta(u2)).toBe(25);
	});

	test("a bonus in the ledger from the event of a finished step is proof", async () => {
		const { set, u1 } = await finishedAt(BEFORE);
		// Pay it for real, then forget the mark: `since` alone would say unpaid.
		await UserChallengeModel.updateOne(
			{ _id: u1 },
			{ $set: { completedAt: null, progress: 0, status: "active" } }
		);
		counters(A, { [`challenge:${u1}`]: 50 });
		await suite.sim.flush();
		await ChallengeUserStateModel.updateMany({}, { $set: { bonusSetIds: [] } });
		const later = new Date(Date.now() + 3_600_000);
		const [pack] = await markPaidBonuses(later, false);
		expect(pack).toMatchObject({ name: set.name, toMark: 1 });
	});

	test("a player who has not finished the rest is not marked", async () => {
		const other = await join(B);
		const { set } = await finishedAt(AFTER);
		const steps = await ChallengeModel.find({ setId: set._id }).lean();
		await UserChallengeModel.insertMany(
			steps.map((step) => ({
				challengeId: step._id,
				setId: set._id,
				steamId: B,
				userId: other,
			}))
		);
		await markPaidBonuses(SINCE, true);
		const marked = await ChallengeUserStateModel.find({
			bonusSetIds: set._id,
		}).lean();
		expect(marked).toHaveLength(1);
		expect(String(marked[0]?.userId)).not.toBe(String(other));
		expect(marked[0]?.userId).toBeInstanceOf(mongoose.Types.ObjectId);
	});
});
