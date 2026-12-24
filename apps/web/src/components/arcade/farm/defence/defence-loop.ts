/**
 * The clock of a fight and the picture of it the page draws. The rules step the
 * game in place (@hype/contracts/farm-defence-engine); React gets a fresh copy
 * after every tick.
 */
import { stepDefence } from "@hype/contracts/farm-defence-engine";
import type {
	DefenceGame,
	DefenceOrder,
	FieldCrop,
	FieldEffect,
	FieldRobot,
} from "@hype/contracts/farm-defence-game";
import { DEFENCE, type DefenceTwist } from "@hype/contracts/farm-defence-rules";

export const TICK_MS = 1000 / DEFENCE.ticksPerSecond;

/** The most ticks one frame plays. A longer gap (a tab in the background, a
 * sleeping phone) is a pause, not a fight nobody saw. */
const MOST_TICKS = 5;

/** How long a shot or a blast stays on the field, in ticks. */
const EFFECT_TICKS = 7;

/**
 * The ticks that are due `gapMs` after the last one, and the time that is
 * used up by them. Never more than the wall clock allows: the server checks.
 */
export function ticksDue(gapMs: number): { ticks: number; usedMs: number } {
	const due = Math.max(0, Math.floor(gapMs / TICK_MS));
	return due > MOST_TICKS
		? { ticks: MOST_TICKS, usedMs: gapMs }
		: { ticks: due, usedMs: due * TICK_MS };
}

/** A run under way: the game, the orders given and what still shows. */
export interface DefenceRun {
	effects: { effect: FieldEffect; tick: number }[];
	game: DefenceGame;
	orders: DefenceOrder[];
}

/** What the page draws. */
export interface DefenceView {
	barn: number;
	breakLeft: number;
	/** Robots of this wave that are not on the field yet. */
	coming: number;
	crops: FieldCrop[];
	destroyed: number;
	effects: FieldEffect[];
	held: number;
	phase: DefenceGame["phase"];
	robots: FieldRobot[];
	scrap: number;
	seed: number;
	tick: number;
	twist: DefenceTwist;
	wave: number;
}

/** Plays `ticks` ticks, and keeps the effects of the last few. */
export function playTicks(run: DefenceRun, ticks: number) {
	const { game } = run;
	for (let i = 0; i < ticks && game.phase !== "over"; i += 1) {
		stepDefence(game);
		for (const effect of game.effects) {
			run.effects.push({ effect, tick: game.tick });
		}
	}
	run.effects = run.effects.filter(
		({ tick }) => game.tick - tick < EFFECT_TICKS
	);
}

export const viewOf = ({ effects, game }: DefenceRun): DefenceView => ({
	barn: game.barn,
	breakLeft: game.breakLeft,
	coming: game.coming.length,
	crops: game.crops.map((crop) => ({ ...crop })),
	destroyed: game.destroyed,
	effects: effects.map(({ effect }) => effect),
	held: game.held,
	phase: game.phase,
	robots: game.robots.map((robot) => ({ ...robot })),
	scrap: game.scrap,
	seed: game.seed,
	tick: game.tick,
	twist: game.twist,
	wave: game.wave,
});
