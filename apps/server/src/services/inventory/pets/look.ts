// The look of a pet (#366): one of the player skins of the game, shown at the
// size of a pet. A player has one pick, which goes with whichever pet they
// wear; the genes, name, perks and hunger stay those of the pet. A Titan+ skin
// needs an active Titan+, now and every time the game reads it
// (services/game/items/pet-slot.ts). A pick in the game comes in as the event
// `cosmetics.set` and lands in the same field.
import type {
	PetLookOption,
	PetLooksResponse,
	SetPetLookResponse,
} from "@hype/contracts/pets/api";
import { petPicture } from "@hype/contracts/pets/picture";
import { petSpecies } from "@hype/contracts/pets/species";
import { GameCosmeticsModel } from "@hype/db";
import { PET_LOOKS, petLook } from "@hype/game-contract";

import { isPlusActive } from "../../core/badges";
import { InventoryError } from "../errors";
import type { Id, Owner } from "../items";

type PlusUntil = Date | null | undefined;

const optionsFor = (plusUntil: PlusUntil): PetLookOption[] => {
	const member = isPlusActive(plusUntil);
	return PET_LOOKS.flatMap(({ plus, species: id }) => {
		const species = petSpecies(id);
		return species
			? [
					{
						id,
						name: species.name,
						owned: member || !plus,
						picture: petPicture(species),
						plus,
					},
				]
			: [];
	});
};

/** What a player picked, and every look with whether it is theirs to pick. */
export async function petLooks(
	userId: Id,
	plusUntil: PlusUntil
): Promise<PetLooksResponse> {
	const doc = await GameCosmeticsModel.findOne(
		{ userId },
		{ petLook: 1 }
	).lean<{ petLook?: string }>();
	return {
		look: petLook(doc?.petLook)?.species ?? null,
		options: optionsFor(plusUntil),
	};
}

/**
 * Pick a look, or null for the pet's own one. The rev watch of
 * `game_cosmetics` tells the player's server.
 */
export async function setPetLook(
	owner: Owner,
	plusUntil: PlusUntil,
	id: number | null
): Promise<SetPetLookResponse> {
	const look =
		id === null ? null : PET_LOOKS.find(({ species }) => species === id);
	if (look === undefined) {
		throw new InventoryError(
			400,
			"INVALID_LOOK",
			"A pet cannot look like that."
		);
	}
	if (look?.plus && !isPlusActive(plusUntil)) {
		throw new InventoryError(
			403,
			"PLUS_REQUIRED",
			"This look is part of Titan+."
		);
	}
	const { steamId, userId } = owner;
	await GameCosmeticsModel.updateOne(
		{ steamId },
		{ $setOnInsert: { steamId, userId } },
		{ upsert: true }
	);
	await GameCosmeticsModel.updateOne(
		{ steamId },
		{
			$set: { petLook: look?.model ?? "", "updatedAt.petLook": new Date() },
		}
	);
	return { look: look?.species ?? null };
}
