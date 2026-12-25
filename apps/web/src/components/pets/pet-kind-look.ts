// How a pet species looks on its own (#2053): what a catalog tile shows, which
// is no pet of anybody. Apart from ./pet-model, since it needs the species list.
import type { PetCopyView } from "@hype/contracts/pets/copy-view";
import { PET_SIZE_NORMAL } from "@hype/contracts/pets/gene-looks";
import { PET_SPECIES } from "@hype/contracts/pets/species";

/** What the 3D stage reads of a pet. */
export type PetLook = Pick<
	PetCopyView,
	"colour" | "effect" | "size" | "skin" | "species"
>;

/** The normal look of the species with this name, as its item is named; null
 * when there is none. */
export function petKindLook(name: string): PetLook | null {
	for (const species of PET_SPECIES.values()) {
		if (species.name === name) {
			return {
				colour: "",
				effect: "",
				size: PET_SIZE_NORMAL,
				skin: species.skin,
				species: species.id,
			};
		}
	}
	return null;
}
