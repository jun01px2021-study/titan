// What a player reads when the server refuses something with a pet (#1608),
// by the code of the answer. A code that is not listed keeps the server's
// own message.
import { PET_NAME_MAX } from "@hype/contracts/pets/names";

import { ApiError } from "@/lib/api-client";

const REFUSALS = {
	breed: {
		BABY: "One of these pets is still a baby.",
		BREEDING_BUSY: "You have an egg already. Hatch it first.",
		ITEM_NOT_FOUND:
			"One of these pets is no longer in your inventory, or it is wrapped.",
		LITTER_LIMIT: "One of these pets has had all of its litters.",
		NOT_FED: "One of these pets is hungry. Feed it first.",
		PET_IN_TRADE:
			"One of these pets is in an open trade offer. Cancel the offer first.",
		PRICE_CHANGED: "The price is another one now. Look at it again.",
		RELATED: "These two are family and cannot have young.",
		RESTING: "One of these pets still rests.",
		SAME_GENDER: "Pick one female and one male pet.",
		SAME_PET: "Pick two pets.",
	},
	feed: {
		ITEM_NOT_FOUND:
			"This pet is no longer in your inventory, or it is wrapped.",
		NOT_OWNED: "You have none of this food left.",
		PET_FULL: "Your pet is full. No food was used.",
	},
	hatch: {
		ITEM_GONE: "This egg was already hatched.",
		ITEM_NOT_FOUND: "This egg is no longer in your inventory.",
		ITEM_WRAPPED: "Unwrap the egg before you hatch it.",
		NOT_AN_EGG: "This item is not a pet egg.",
	},
	hatchBred: {
		EGG_HATCHED: "This egg has hatched already.",
		EGG_NOT_READY: "This egg is not ready yet.",
		ITEM_NOT_FOUND: "This egg is not yours, or it is gone.",
	},
	look: {
		INVALID_LOOK: "A pet cannot look like that. Pick another look.",
		PLUS_REQUIRED: "This look comes with Titan+.",
	},
	name: {
		INVALID_NAME: `Use up to ${PET_NAME_MAX} characters, without quotes, braces, backslashes or invisible characters.`,
		ITEM_NOT_FOUND:
			"This pet is no longer in your inventory, or it is wrapped.",
		NAME_NOT_ALLOWED: "This name is not allowed. Pick another one.",
	},
	title: {
		ITEM_NOT_FOUND:
			"This pet or this title is no longer in your inventory, or it is wrapped.",
		ITEM_WRAPPED: "Unwrap this title before you use it.",
		NOT_A_PET_TITLE: "This item is not a pet title.",
		TITLE_NOT_EARNED: "Your pet has not earned this title yet.",
	},
} as const satisfies Record<string, Record<string, string>>;

export type PetAction = keyof typeof REFUSALS;

/** Also shown while typing, before anything is sent. */
export const PET_NAME_RULE = REFUSALS.name.INVALID_NAME;

export function petRefusal(action: PetAction, error: unknown): string {
	const texts: Readonly<Record<string, string>> = REFUSALS[action];
	const known = error instanceof ApiError ? texts[error.code ?? ""] : undefined;
	if (known) {
		return known;
	}
	return error instanceof Error && error.message
		? error.message
		: "Something went wrong. Please try again.";
}
