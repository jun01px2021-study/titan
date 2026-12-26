// A player's own pets as things to pick from: for a food or a title (#2060) and
// for breeding (#2017).
import type { OwnPet, PetsResponse } from "@hype/contracts/pets/api";
import type { PetCopyView } from "@hype/contracts/pets/copy-view";
import Link from "next/link";

import type { PickerItem } from "@/components/items/picker/item-picker";

/** The name its owner gave it, or its species. */
export const nameOf = (pet: OwnPet): string => pet.name || pet.speciesName;

/** The pet as every item card shows it: with the words of an earned title. */
export const petCopyOf = (own: OwnPet): PetCopyView => ({
	...own,
	title: own.title?.earned ? own.title.text : "",
});

export interface PetChoice extends PickerItem {
	own: OwnPet;
}

/** The pet as its tile and the picker show it. */
export const choiceOf = (own: OwnPet): PetChoice => ({
	...own.item,
	id: own.id,
	level: own.level,
	own,
	pet: petCopyOf(own),
	serial: own.serial,
	unusual: own.unusual,
});

/** Every pet that is listed, the one that is out first. */
export const petChoices = ({ pets, worn }: PetsResponse): PetChoice[] =>
	[...(worn ? [worn] : []), ...pets.filter(({ id }) => id !== worn?.id)].map(
		choiceOf
	);

/** Said to a player without a pet, where one is needed. */
export function NoPetYet() {
	return (
		<p className="text-muted-foreground text-sm">
			You have no pet yet. Hatch one from a{" "}
			<Link className="underline underline-offset-2" href="/shop?q=Pet+Egg">
				Pet Egg
			</Link>
			.
		</p>
	);
}
