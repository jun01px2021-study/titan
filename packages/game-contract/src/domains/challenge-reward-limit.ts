// The limit on challenge rewards (titantf/titan#219) as the `challenges`
// section and the notice `challenges.completed` carry it.
// Split from ./challenges-contracts for the file length.
import { z } from "zod";

import { UnixSeconds } from "../common";

const count = z.number().int().min(0);

/** 0 in a limit: that span has none, and its other two numbers are 0. */
export const ChallengeRewardLimitSchema = z.object({
	dayLimit: count,
	/** Unix seconds when `dayUsed` starts again from 0. */
	dayResetsAt: UnixSeconds,
	dayUsed: count,
	weekLimit: count,
	weekResetsAt: UnixSeconds,
	weekUsed: count,
});
export type ChallengeRewardLimit = z.infer<typeof ChallengeRewardLimitSchema>;

export const ChallengeRewardLimitShape = {
	/** Absent while staff set no limit. */
	rewardLimit: ChallengeRewardLimitSchema.optional(),
};
