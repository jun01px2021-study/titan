// One line in the server log when a goal of a game mode's campaign gets its
// first points (titantf/titan#1977), or one of Christmas Wonderland (#2000):
// the proof that the goal counts. It names the server, the map and the goal,
// never the player.
import { log } from "evlog";

import { isChristmasStep } from "../../challenges/christmas-wonderland-data";
import { MODE_STEP_PREFIX } from "../../challenges/mode-pack-steps";
import type { EventCtx } from "../core/registry";

interface Goal {
	_id: unknown;
	name: string;
	stepKey?: string | null;
}

/** A goal of a mode's campaign, or of Christmas Wonderland (#2000). */
const isWatched = ({ _id, stepKey }: Goal): boolean =>
	stepKey?.startsWith(MODE_STEP_PREFIX) || isChristmasStep(String(_id));

export function noteFirstPoints(
	ctx: EventCtx,
	map: string,
	goal: Goal,
	points: number
): void {
	if (points > 0 && isWatched(goal)) {
		ctx.afterCommit(() =>
			log.info({
				action: "challenges.mode_goal_counted",
				goal: goal.name,
				map,
				points,
				server: ctx.server.name,
				stepKey: goal.stepKey ?? undefined,
			})
		);
	}
}
