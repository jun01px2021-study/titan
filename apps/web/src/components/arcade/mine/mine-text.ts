/**
 * Australium Mine: what the page works out from the server's last answer.
 * Pure, and with the same rules the server uses (mine-rules.ts), so a number
 * on the page is the number the server comes to. Display only: every answer
 * replaces it.
 */
import type { MineState } from "@hype/contracts/mine";
import {
	emptyLevels,
	MINE_GRAINS,
	MINE_ROCK_AT,
	MINE_RULES,
	type MineHelperId,
	type MineLevels,
	mineAdd,
	mineBarPrice,
	mineBarsFor,
	mineHitGrains,
	mineLevelsFor,
	minePrice,
	mineRockStage,
	mineSecondGrains,
} from "@hype/contracts/mine-rules";
import { formatNumber } from "@/lib/format";

/** Whole ore in `grains`, never more than there is. */
export const oreOf = (grains: number): number =>
	Math.floor(grains / MINE_GRAINS);

/** Ore with its tenth while it is small: "1.1", "86", "12.3K". */
export function oreText(grains: number): string {
	const tenth = grains % MINE_GRAINS;
	const ore = formatNumber(oreOf(grains));
	return tenth > 0 && grains < 1000 * MINE_GRAINS ? `${ore}.${tenth}` : ore;
}

/** The mine right now: the last answer, and what was dug since then. */
export function mineNow(state: MineState, passedMs: number, hits: number) {
	const seconds = Math.min(
		state.secondsLeft,
		Math.max(0, Math.floor(passedMs / 1000))
	);
	const perHit = mineHitGrains(state.levels, state.vein);
	const perSecond = mineSecondGrains(state.levels, state.vein);
	const more = perSecond * seconds + perHit * hits;
	return {
		dug: mineAdd(state.dug, more),
		grains: mineAdd(state.grains, more),
		perHit,
		perSecond,
		/** Helpers that waited eight hours stand still until the next hit. */
		stopped: perSecond > 0 && state.secondsLeft - seconds <= 0,
	};
}
export type MineNow = ReturnType<typeof mineNow>;

/** How many levels one press buys. */
export const BUY_STEPS = ["1", "10", "max"] as const;
export type BuyStep = (typeof BUY_STEPS)[number];

/** What one press on a helper's button buys, and if the ore is enough. */
export function buyPlan(
	id: MineHelperId,
	level: number,
	grains: number,
	step: BuyStep
) {
	const left = MINE_RULES.levels - level;
	const count =
		step === "max"
			? Math.max(1, mineLevelsFor(id, level, grains))
			: Math.min(Number(step), left);
	const price = minePrice(id, level, count);
	return { count, full: left <= 0, price, ready: left > 0 && price <= grains };
}

/** Grains a second one helper digs at `level`. */
export const helperGrains = (
	id: MineHelperId,
	level: number,
	vein: number
): number => mineSecondGrains({ ...emptyLevels(), [id]: level }, vein);

/** Levels bought in the whole mine, out of 300. */
export const levelsIn = (levels: MineLevels): number =>
	Object.values(levels).reduce((sum, level) => sum + level, 0);

/** What the furnace can do now. */
export function smeltPlan(
	{ bars, week }: Pick<MineState, "bars" | "week">,
	grains: number
) {
	const centsLeft = Math.max(0, week.capCents - week.paidCents);
	/** The last bar of a week pays what is left, so it counts too. */
	const payable = Math.ceil(centsLeft / MINE_RULES.barCents);
	const ready = Math.min(payable, mineBarsFor(bars, grains));
	return {
		dayFull: bars >= MINE_RULES.barsPerDay,
		nextPrice: mineBarPrice(bars),
		pays: Math.min(centsLeft, ready * MINE_RULES.barCents),
		price: mineBarPrice(bars, ready),
		ready,
		weekFull: centsLeft === 0,
	};
}

/** How far the rock is open: its picture, and the way to the next one. */
export function rockProgress(dug: number) {
	const stage = mineRockStage(dug);
	const next = MINE_ROCK_AT[stage];
	const from = stage === 0 ? 0 : (MINE_ROCK_AT[stage - 1] ?? 0);
	return {
		next: next === undefined ? null : next * MINE_GRAINS,
		share:
			next === undefined
				? 1
				: Math.min(1, (dug / MINE_GRAINS - from) / (next - from)),
		stage,
	};
}

/** "7 h 59 min", "12 min". */
export function spanText(seconds: number): string {
	const minutes = Math.max(1, Math.ceil(seconds / 60));
	const hours = Math.floor(minutes / 60);
	return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}
