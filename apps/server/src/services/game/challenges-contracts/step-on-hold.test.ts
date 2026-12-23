// A pack step on hold (#776) can't be finished: it never keeps the pack's
// bonus from the players who did the rest.
import { expect, test } from "bun:test";

import { ChallengeModel, ProfileModel, UserChallengeModel } from "@hype/db";

import {
	A,
	counters,
	dataOf,
	join,
	seedChallenges,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";
import { PAUSED_GAMEMODE } from "./game-fit";

setupSuite();

test("the last step in play pays the bonus of a pack with a step on hold", async () => {
	const userId = await join(A);
	const { u1, u2 } = await seedChallenges(userId, A);
	const held = await UserChallengeModel.findById(u2).lean();
	await ChallengeModel.updateOne(
		{ _id: held?.challengeId },
		{ $set: { filter: { gamemodes: { any: [PAUSED_GAMEMODE] }, v: 1 } } }
	);
	counters(A, { [`challenge:${u1}`]: 50 });
	const out = await suite.sim.flush();
	const notice = out.responses[0]?.body?.notices.find(
		(n) => n.kind === "challenges.completed"
	);
	expect(dataOf<{ set: { name: string } | null }>(notice).set?.name).toBe(
		"Starter Pack"
	);
});

test("the step comes back: finishing it pays no second bonus (#1773)", async () => {
	const userId = await join(A);
	const { u1, u2 } = await seedChallenges(userId, A);
	const held = await UserChallengeModel.findById(u2).lean();
	const hold = (filter: object) =>
		ChallengeModel.updateOne({ _id: held?.challengeId }, { $set: { filter } });
	const finish = async (id: string, points: number) => {
		counters(A, { [`challenge:${id}`]: points });
		const out = await suite.sim.flush();
		const notice = out.responses[0]?.body?.notices.find(
			(n) => n.kind === "challenges.completed"
		);
		return dataOf<{ set: { name: string } | null }>(notice).set;
	};
	const gems = async () =>
		(await ProfileModel.findOne({ steamId: A }, { gems: 1 }).lean())?.gems;

	await hold({ gamemodes: { any: [PAUSED_GAMEMODE] }, v: 1 });
	expect((await finish(u1, 50))?.name).toBe("Starter Pack");
	expect(await gems()).toBe(25);

	await hold({ v: 1 });
	expect(await finish(u2, 1000)).toBeNull();
	expect((await UserChallengeModel.findById(u2).lean())?.status).toBe(
		"completed"
	);
	expect(await gems()).toBe(25);
});
