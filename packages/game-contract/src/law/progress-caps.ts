// Progress plausibility caps of the law-module counters `challenge:*`,
// `community:*` and `contract:*` (ARCHITECTURE.md §9.3 item 5), re-exported by
// the challenges-contracts domain contract.

import { LAW_AMOUNT_CODES } from "./vocabulary";

/**
 * Law modules whose `amount` is a magnitude get the high progress cap; every
 * other module counts events (§9.3 item 5). The same list as `quest:*`
 * (`LAW_AMOUNT_CODES`).
 */
export const LAW_MAGNITUDE_MODULES = LAW_AMOUNT_CODES;

/** Progress caps per minute of counter window (+ one minute of burst). */
export const LAW_PROGRESS_CAPS = { count: 120, magnitude: 50_000 } as const;

/** A progress cap: points per minute of counter window, plus a burst. */
export interface ProgressCap {
	burst: number;
	perMinute: number;
}

/**
 * Amount codes the plugin itself sends at a fixed pace get their own, much
 * lower cap instead of the 50 000/min magnitude one (#727):
 * - `play_time`: titan-law playtime.sp sends 1 point per full minute on
 *   RED/BLU, so 1/min; the burst of 2 covers a flush window boundary and the
 *   minute the plugin carries over a map change.
 * - `distance` / `distance_air`: distance.sp sends at most 1 point per half
 *   second for each code (one of the two per tick), so 120/min; the burst of
 *   one minute covers timer and flush window jitter.
 * - `newyear_show`: newyear.sp sends 1 point per hourly show (#1684).
 * - `play_active`: the same minute as `play_time`, only while not AFK (#2089).
 * - `open_inventory`: titan-items sends 1 point for the inventory opened, at
 *   most once a minute (#2089).
 * A Map, so a module named like an Object prototype key gets no entry.
 */
export const LAW_PROGRESS_RATE_CAPS: ReadonlyMap<string, ProgressCap> = new Map<
	string,
	ProgressCap
>([
	["distance", { burst: 120, perMinute: 120 }],
	["distance_air", { burst: 120, perMinute: 120 }],
	["newyear_show", { burst: 1, perMinute: 1 }],
	["open_inventory", { burst: 1, perMinute: 1 }],
	["play_active", { burst: 2, perMinute: 1 }],
	["play_time", { burst: 2, perMinute: 1 }],
]);

const isMagnitudeModule = (module: string): boolean =>
	(LAW_MAGNITUDE_MODULES as readonly string[]).includes(module);

/** Progress cap of a law module (own rate cap, else its class cap). */
export const progressCap = (module: string): ProgressCap => {
	const own = LAW_PROGRESS_RATE_CAPS.get(module);
	if (own) {
		return own;
	}
	const perMinute = isMagnitudeModule(module)
		? LAW_PROGRESS_CAPS.magnitude
		: LAW_PROGRESS_CAPS.count;
	return { burst: perMinute, perMinute };
};

export const progressCapPerMinute = (module: string): number =>
	progressCap(module).perMinute;

/**
 * Score contracts count qualifying HITS (legacy added the task CP on every
 * law event): magnitude modules fire once per damage/heal instance (a
 * flamethrower or minigun many times a second), count modules once per
 * occurrence. Hits per minute of counter window (+ one minute of burst).
 * Codes with their own rate cap send one point per hit, so their hits share
 * that cap.
 */
export const SCORE_HIT_CAPS = { count: 120, magnitude: 1200 } as const;

export const scoreHitCap = (module: string): ProgressCap => {
	const own = LAW_PROGRESS_RATE_CAPS.get(module);
	if (own) {
		return own;
	}
	const perMinute = isMagnitudeModule(module)
		? SCORE_HIT_CAPS.magnitude
		: SCORE_HIT_CAPS.count;
	return { burst: perMinute, perMinute };
};

export const scoreHitsPerMinute = (module: string): number =>
	scoreHitCap(module).perMinute;
