"use client";

// A pet in the item viewer (#2037): its own model in its skin and tint, at its
// own size, with the effect it has. It stands on the same stage as a mini hat.
import type { PetCopyView } from "@hype/contracts/pets/copy-view";
import { DEFAULT_ASSET_BASE, itemModelUrl } from "@hype/tf-stage";

import { LOST_FX_BASE } from "@/components/commerce/plus-lost";
import { PET_EFFECT_IDS, petModelOf } from "@/components/pets/pet-model";
import { WornStageScene } from "@/components/worn-look/worn-look-stage";

export function PetStage({
	name,
	pet,
	unusual,
}: {
	name: string;
	pet: PetCopyView;
	/** The effect of an Unusual pet, in place of its small one. */
	unusual: number | undefined;
}) {
	const row = petModelOf(pet);
	const effect = unusual ?? PET_EFFECT_IDS[pet.effect];
	return row ? (
		<figure aria-label={name} className="tf2-skin-stage">
			<WornStageScene
				fill
				label={`${name}, drag to turn`}
				models={{
					bodygroups: {},
					effect: effect ? { base: LOST_FX_BASE, id: effect } : undefined,
					items: [],
					pet: {
						scale: (row.scale * pet.size) / 100,
						skin: pet.skin,
						upright: ((row.upright ?? 1) * Math.PI) / 2,
						wash: pet.colour || undefined,
					},
					player: itemModelUrl(DEFAULT_ASSET_BASE, row.model),
					team: "blu",
				}}
				turn="spin"
			/>
		</figure>
	) : null;
}
