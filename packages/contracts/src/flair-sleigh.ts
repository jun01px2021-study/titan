// The Sleigh Pilot Cap: the look of a year in Smissmas Sleigh Run, the arcade
// game of every December (./sleigh-season). It carries its year on a brass
// tag. The campaign contract of that December pays it (server
// services/challenges/sleigh-pack.ts); it is never sold and never traded.
//
// One drawing serves every year (components/flair/hats-sleigh.tsx, colours in
// flair-sleigh.css), so a new season needs no new art. It is an event item
// (`event` on the item): lists show it only to players who own it. The test
// "a cap for the next seasons" (./flair-sleigh.test.ts) fails years before the
// last one below is used up.
import type { FlairItem } from "./flair-item";

/** The first and the last December that has a cap. */
export const SLEIGH_HAT_FIRST = 2026;
export const SLEIGH_HAT_LAST = 2035;

/** Years that have a cap, oldest first. */
export const SLEIGH_HAT_YEARS: readonly number[] = Array.from(
	{ length: SLEIGH_HAT_LAST - SLEIGH_HAT_FIRST + 1 },
	(_, i) => SLEIGH_HAT_FIRST + i
);

/** The season's name, on its cap ("Earned in Smissmas Sleigh Run 2026"). */
export const sleighEvent = (year: number): string =>
	`Smissmas Sleigh Run ${year}`;

/** Catalogue id of a year's cap. */
export const sleighHatId = (year: number) => `hat-sleigh-${year}`;

/** The cap of the December of `year`, or null when that year has none. */
export const sleighHatFor = (year: number): string | null =>
	SLEIGH_HAT_YEARS.includes(year) ? sleighHatId(year) : null;

/** The caps as flair items, oldest first (spread into FLAIR). */
export const SLEIGH_HAT_FLAIR: readonly FlairItem[] = SLEIGH_HAT_YEARS.map(
	(year): FlairItem => {
		const event = sleighEvent(year);
		return {
			animated: true,
			blurb: `A leather pilot cap with goggles, small antlers and a red nose light that blinks. Its brass tag says ${year}: you flew the sleigh that December.`,
			event,
			id: sleighHatId(year),
			kind: "hat",
			name: `Sleigh Pilot Cap (${year})`,
			quality: "Mythic",
			source: { kind: "event", label: event },
		};
	}
);
