// The First steps of a new player (titantf/titan#2089), as
// `challenges.items.<i>` of the snapshot carries them. Split from
// ./challenges-contracts for the file length.
import { z } from "zod";

import { UnixSeconds } from "../common";

/** All absent on any other challenge. */
export const ChallengeFirstStepShape = {
	/** Which step of the set it is, from 1. */
	firstStep: z.number().int().min(1).optional(),
	/** How many steps the set has, the finished ones too. */
	firstSteps: z.number().int().min(1).optional(),
	/** From then on it counts ("play again tomorrow"). Absent: now. */
	opensAt: UnixSeconds.optional(),
	/** What it pays, ready to show. */
	reward: z.string().optional(),
	/** What to do, ready to show. */
	task: z.string().optional(),
};
