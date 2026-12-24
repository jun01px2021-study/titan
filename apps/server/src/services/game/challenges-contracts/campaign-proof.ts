// One line in the server log when a goal of a game mode's campaign gets its
// first points (titantf/titan#1977): the proof that the goal counts in its
// mode. It names the server, the map and the goal, never the player.
import { log } from "evlog";

import { MODE_STEP_PREFIX } from "../../challenges/mode-pack-steps";
import type { EventCtx } from "../core/registry";

export function noteFirstPoints(
	ctx: EventCtx,
	map: string,
	{ name, stepKey }: { name: string; stepKey?: string | null },
	points: number
): void {
	if (points > 0 && stepKey?.startsWith(MODE_STEP_PREFIX)) {
		ctx.afterCommit(() =>
			log.info({
				action: "challenges.mode_goal_counted",
				goal: name,
				map,
				points,
				server: ctx.server.name,
				stepKey,
			})
		);
	}
}
