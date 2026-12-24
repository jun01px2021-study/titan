// The one roll that makes a copy Shiny (#313). The item gateway
// (./item-gateway.ts) asks once for each copy it creates, so a drop, a single
// chest and a bulk opening all have the same odds, and no other step of the
// server ever sets the mark: it only travels with the copy (ITEM_COPY_FIELDS).
import { DROP_HOW_BY_ORIGIN } from "@hype/contracts/item-history";
import { canBeShiny, SHINY_ONE_IN } from "@hype/contracts/shiny";
import { randomInt } from "@hype/db/lib/fair";

import type { ItemCause } from "./item-history";

/** A whole number from `min` up to, but not including, `maxExclusive`. */
export type ShinyRng = (min: number, maxExclusive: number) => number;

let source: ShinyRng | null = randomInt;

/** Tests only: a fixed roll, null for never, nothing for the real one. */
export function setShinyRollForTests(rng: ShinyRng | null = randomInt): void {
	source = rng;
}

/**
 * Whether copies made for this reason roll: the feed calls them a drop or an
 * unbox. What is bought, crafted, earned as a reward, given or handed out by
 * staff never does.
 */
const rolls = ({ origin }: Pick<ItemCause, "origin">): boolean => {
	const how = DROP_HOW_BY_ORIGIN[origin];
	return how === "drop" || how === "unbox";
};

/** One roll for one new copy of an item of this type. */
export const rollShiny = (
	type: string | null | undefined,
	cause: Pick<ItemCause, "origin">
): boolean =>
	source !== null &&
	rolls(cause) &&
	canBeShiny(type) &&
	source(0, SHINY_ONE_IN) === 0;

/** The mark as it is stored: absent on a copy that is not Shiny. */
export const shinyMark = (
	shiny: boolean | null | undefined
): { shiny?: true } => (shiny ? { shiny: true } : {});
