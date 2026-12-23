// A pack step on hold (#776) can't be finished: it never keeps the pack's
// bonus from the players who did the rest.
import { expect, test } from "bun:test";

import { ChallengeModel, UserChallengeModel } from "@hype/db";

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
