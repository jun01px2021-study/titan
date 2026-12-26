// Why a pet can't breed, in a few words under it (#2017).
import type { OwnPet } from "@hype/contracts/pets/api";
import {
	type PetNoPair,
	type PetNotReady,
	petNotReady,
} from "@hype/contracts/pets/breeding";
import { PET_LITTER_LIMIT, petDay } from "@hype/contracts/pets/rest";

const until = (iso: string | null): string =>
	iso ? ` until ${petDay(new Date(iso))}` : "";

const REASONS: Readonly<
	Record<PetNoPair | PetNotReady, (pet: OwnPet) => string>
> = {
	BABY: ({ grownAt }) => `A baby${until(grownAt)}`,
	LITTER_LIMIT: () => `Had all of its ${PET_LITTER_LIMIT} litters`,
	NOT_FED: () => "Hungry, feed it first",
	RELATED: () => "Family of the other pet",
	RESTING: ({ restsUntil }) => `Rests${until(restsUntil)}`,
	SAME_GENDER: () => "The same gender",
	SAME_PET: () => "The same pet",
};

/** "Rests until 30 December". */
export const whyNot = (reason: PetNoPair | PetNotReady, pet: OwnPet): string =>
	REASONS[reason](pet);

/**
 * What stops the choice of a pet: a hungry one can be picked, for its food is
 * right under it then.
 */
export const blockedBy = (
	reason: PetNoPair | PetNotReady | null,
	pet: OwnPet
): string | null =>
	reason === null || reason === "NOT_FED" ? null : whyNot(reason, pet);

const dateOf = (iso: string | null) => (iso ? new Date(iso) : null);

/** Why this pet can't breed at `now`, by the rules the server has. */
export const ownReason = (own: OwnPet, now: Date): PetNotReady | null =>
	petNotReady(
		{
			food: own.food,
			gender: own.gender,
			grownAt: dateOf(own.grownAt),
			litters: own.litters,
			parents: own.parents,
			restsUntil: dateOf(own.restsUntil),
			serial: own.serial ?? 0,
		},
		now
	);
