/**
 * Rules of The Old Pond (`/arcade/fishing`) that the server and the page
 * share: times, weights and prices. The things in the pond are in
 * ./fishing-catches, the fight on the line in ./fishing-reel. Zod free.
 *
 * The server rolls what bites, when and how heavy it is as the line goes in,
 * and says none of it before the time has come.
 */
import type { FishingCatch } from "./fishing-catches";
import { REEL_TICK_MS, reelLimit } from "./fishing-reel";

export const FISHING_RULES = {
	/** Catches the basket holds. */
	basket: 30,
	/** The float goes under this long after the cast, at the soonest. */
	biteMinMs: 3000,
	/** And at the latest. */
	biteMaxMs: 9000,
	/** Rows of the weekly board. */
	boardSize: 25,
	/** How much shorter than the real time a fight may look, for clock jitter. */
	reelGraceMs: 250,
	/** How long after the longest fight its result may still arrive. */
	reelLateMs: 20_000,
	/** Time to strike once the float is under, the way there and back included. */
	strikeMs: 2200,
	/** The same on a calm line. */
	strikeCalmMs: 4500,
	/** A strike sooner than this was not an answer to the float: a guess. */
	strikeMinMs: 100,
} as const;

/** How long the strike may take. */
export const strikeWindow = (calm: boolean): number =>
	calm ? FISHING_RULES.strikeCalmMs : FISHING_RULES.strikeMs;

export type StrikeResult = "early" | "hooked" | "late";

/** What a strike is worth, by the server's clock alone. */
export function judgeStrike(
	biteAt: number,
	now: number,
	calm: boolean
): StrikeResult {
	const after = now - biteAt;
	if (after < FISHING_RULES.strikeMinMs) {
		return "early";
	}
	return after > strikeWindow(calm) ? "late" : "hooked";
}

/** The longest a hooked line stays open, from the strike on. */
export const reelOpenMs = (calm: boolean): number =>
	reelLimit(calm) * REEL_TICK_MS + FISHING_RULES.reelLateMs;

/**
 * Weight from two rolls in [0, 1). Their product leans to the light side, so
 * most catches are small and a real giant is a story.
 */
export function rollGrams(thing: FishingCatch, a: number, b: number): number {
	const [low, high] = thing.grams;
	return Math.round(low + (high - low) * a * b);
}

const PULL_MAX = 5;

/**
 * How hard this one fights: a step more or less than its kind, or the same. The
 * page learns it at the strike, and it must not give away what is on the hook.
 */
export const rollPull = (thing: FishingCatch, roll: number): number =>
	Math.min(PULL_MAX, Math.max(1, thing.pull - 1 + Math.floor(roll * 3)));

/** What a catch of this weight sells for, in cents. */
export function catchCents(thing: FishingCatch, grams: number): number {
	const [low, high] = thing.grams;
	const [from, to] = thing.cents;
	const share = Math.min(1, Math.max(0, (grams - low) / (high - low)));
	return Math.round(from + (to - from) * share);
}

const KILO = 1000;

/** "340 g", "2.45 kg", "118 kg". */
export function formatGrams(grams: number): string {
	if (grams < KILO) {
		return `${grams} g`;
	}
	const kilos = grams / KILO;
	return `${kilos < 100 ? Number(kilos.toFixed(2)) : Math.round(kilos)} kg`;
}

/** Order for selling: the dearest first, so the weekly limit takes the best. */
export const byPrice = (
	a: { cents: number; id: string },
	b: { cents: number; id: string }
): number => b.cents - a.cents || a.id.localeCompare(b.id);

/** The catches of `basket` that fit in `leftCents`, dearest first. */
export function sellable<T extends { cents: number; id: string }>(
	basket: readonly T[],
	leftCents: number
): { cents: number; items: T[] } {
	const items: T[] = [];
	let cents = 0;
	for (const item of [...basket].sort(byPrice)) {
		if (cents + item.cents <= leftCents) {
			items.push(item);
			cents += item.cents;
		}
	}
	return { cents, items };
}
