// A Farm defence run played with the shared engine the way the browser plays
// it: the tests send its orders to the server, which plays them again.
import type { DefenceFinishInput } from "@hype/contracts/farm-defence";
import { stepDefence } from "@hype/contracts/farm-defence-engine";
import {
	type DefenceOrder,
	doMove,
	newDefence,
} from "@hype/contracts/farm-defence-game";
import {
	DEFENCE,
	type DefenceCropId,
	defenceTwist,
} from "@hype/contracts/farm-defence-rules";

/** What to have in every lane, first things first: crop, tile, level. */
const PLAN: readonly (readonly [DefenceCropId, number, number])[] = [
	["squash", 0, 1],
	["vine", 4, 1],
	["squash", 1, 1],
	["cabbage", 2, 1],
	["squash", 0, 2],
	["squash", 1, 2],
	["squash", 0, 3],
	["squash", 1, 3],
];

/** The first thing of the plan that is still missing. */
function nextMove(crops: ReturnType<typeof newDefence>["crops"]) {
	for (const [crop, tile, level] of PLAN) {
		for (let lane = 0; lane < DEFENCE.lanes; lane += 1) {
			const there = crops.find((c) => c.lane === lane && c.tile === tile);
			if ((there?.level ?? 0) < level) {
				return { act: "plant", crop, lane, tile } as const;
			}
		}
	}
	return null;
}

/**
 * Plays until `waves` waves are held. The plan holds more than 15 waves of
 * challenge 1; a run that loses the barn first throws.
 */
export function playDefence(
	seed: number,
	day: number | null,
	waves: number
): { input: DefenceFinishInput; ms: number } {
	const game = newDefence(seed, defenceTwist(day));
	const orders: DefenceOrder[] = [];
	while (game.held < waves) {
		if (game.phase === "over") {
			throw new Error(`the barn fell after ${game.held} waves`);
		}
		for (;;) {
			const move = nextMove(game.crops);
			if (!(move && doMove(game, move))) {
				break;
			}
			orders.push({ ...move, tick: game.tick });
		}
		stepDefence(game);
	}
	return {
		input: { orders, ticks: game.tick },
		ms: (game.tick * 1000) / DEFENCE.ticksPerSecond,
	};
}
