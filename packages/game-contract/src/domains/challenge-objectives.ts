// The objectives of a challenge that asks for several things
// (titantf/titan#248), as `challenges.items.<i>` of the snapshot carries them.
// Split from ./challenges-contracts for the file length.
import { z } from "zod";

import { LawFilterSchema } from "../law";

/**
 * Most objectives of one challenge, as MAX_CHALLENGE_OBJECTIVES of
 * @hype/contracts/challenges. titan-challenges reads no more.
 */
export const MAX_GAME_CHALLENGE_OBJECTIVES = 5;

export const ChallengeObjectiveSchema = z.object({
	filter: LawFilterSchema,
	goal: z.number().int().min(0),
	/** LAW module code the objective tracks (`LAW_*`). */
	module: z.string(),
	name: z.string(),
	progress: z.number().int().min(0),
});

/**
 * Both absent on a challenge with one module. Otherwise the item's `goal` is
 * how many objectives finish it, `progress` how many are done, and points go to
 * the counter `challenge:<id>:<n>`, `n` being the place in the list.
 */
export const ChallengeObjectivesShape = {
	/** Every objective, or any one of them. */
	completion: z.enum(["all", "any"]).optional(),
	objectives: z
		.array(ChallengeObjectiveSchema)
		.max(MAX_GAME_CHALLENGE_OBJECTIVES)
		.optional(),
};
