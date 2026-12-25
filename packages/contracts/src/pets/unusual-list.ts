// The effects of an Unusual pet (#1949) and the roll. Server only, like the
// list it is made from (../unusual-effect-list): clients get the name with the
// pet. The roll, the odds and the docs test all take this one list.
import {
	UNUSUAL_ROLL_EFFECTS,
	type UnusualEffect,
} from "../unusual-effect-list";
import type { PetGenes, RandomSource } from "./genes";
import { LEFT_OUT_PET_EFFECTS, UNUSUAL_PET_CHANCE_PCT } from "./unusual";

const LEFT_OUT: ReadonlySet<number> = new Set(
	LEFT_OUT_PET_EFFECTS.map(({ id }) => id)
);

/** Every effect a pet can hatch with; each is as likely as the others. */
export const UNUSUAL_PET_EFFECTS: readonly UnusualEffect[] =
	UNUSUAL_ROLL_EFFECTS.filter(
		({ id, kind }) => kind === "hat" && !LEFT_OUT.has(id)
	);

/** The effect id a pet hatches with, or undefined for the 99 in a hundred without. */
export function rollUnusualPet(random: RandomSource): number | undefined {
	if (random() * 100 >= UNUSUAL_PET_CHANCE_PCT) {
		return;
	}
	const { length } = UNUSUAL_PET_EFFECTS;
	return UNUSUAL_PET_EFFECTS[
		Math.min(length - 1, Math.floor(random() * length))
	]?.id;
}

/**
 * The genes of a pet that hatched Unusual: its effect takes the place of the
 * small one, so it never has two. What it can pass on stays.
 */
export const withoutSmallEffect = <T extends PetGenes>(genes: T): T =>
	genes.effect ? { ...genes, effect: { ...genes.effect, shown: 0 } } : genes;
