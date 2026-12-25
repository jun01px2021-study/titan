// Which steps a campaign shows, and which campaigns are shown at all
// (titantf/titan#2000). A campaign without a step is never listed: not on the
// site, not in the search and not in the game.
import { ChallengeModel, type mongoose } from "@hype/db";

import {
	isStepOnHold,
	STEP_IN_PLAY,
} from "../game/challenges-contracts/game-fit";

export interface ShownSteps<T> {
	/** All of its steps are on hold: nobody can play it any more. */
	ended: boolean;
	steps: T[];
}

/**
 * The steps that players can finish. A campaign with none of those shows the
 * ones it had, with what each player got, and counts as ended.
 */
export function shownSteps<T extends { filter?: unknown }>(
	steps: readonly T[]
): ShownSteps<T> {
	const inPlay = steps.filter((step) => !isStepOnHold(step.filter));
	return inPlay.length > 0
		? { ended: false, steps: inPlay }
		: { ended: steps.length > 0, steps: [...steps] };
}

/** The sets with a step that players can finish. */
export async function playableSetIds(
	setIds: readonly mongoose.Types.ObjectId[]
): Promise<Set<string>> {
	const ids = await ChallengeModel.distinct("setId", {
		...STEP_IN_PLAY,
		setId: { $in: [...setIds] },
	});
	return new Set(ids.map(String));
}
