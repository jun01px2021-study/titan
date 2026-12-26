import type { FamilyPet } from "@hype/contracts/pets/breeding-api";
import { PET_GENDER_LABELS } from "@hype/contracts/pets/gender";
import { petPicture } from "@hype/contracts/pets/picture";
import Link from "next/link";

import { itemHref } from "@/components/items/history/item-href";
import { qualityTextColor } from "@/lib/name-color";

import { PetPortrait } from "./pet-portrait";

/** One pet of a family (#2017), as it was born, with the way to its page. */
export function FamilyPetLink({ pet }: { pet: FamilyPet }) {
	const { sign, word } = PET_GENDER_LABELS[pet.gender];
	return (
		<Link
			className="flex items-center gap-3 rounded-xl bg-tint p-2 hover:bg-tint-strong"
			href={itemHref(pet.serial)}
		>
			<PetPortrait
				className="size-12 shrink-0"
				item={{ image: petPicture({ name: pet.speciesName }), name: "" }}
				pet={pet}
			/>
			<span className="min-w-0 text-sm">
				<span className="block break-words font-semibold">
					{pet.name || pet.speciesName}{" "}
					<span aria-hidden className="text-muted-foreground">
						{sign}
					</span>
					<span className="sr-only">{word}</span>
				</span>
				<span className="block break-words text-muted-foreground text-xs">
					<span style={{ color: qualityTextColor(pet.rarity) }}>
						{pet.unusual ? "Unusual " : ""}
						{pet.rarity}
					</span>
					{pet.name ? ` ${pet.speciesName}` : ""}
				</span>
			</span>
		</Link>
	);
}
