// Pets for the server tests (#1608): a copy with known genes, without an egg.
import type { PetCopy } from "@hype/contracts/pets";
import {
	type PetGene,
	type PetGenes,
	petRarity,
} from "@hype/contracts/pets/genes";
import { petSpecies } from "@hype/contracts/pets/species";
import type { mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import type { Player } from "../history-test-helpers";
import { grantItems } from "../items";
import { TEST_CAUSE } from "../testing";
import { ensurePetDef } from "./pet-def";

const gene = (shown: number): PetGene => ({ hidden: [0, 0], shown });

/** A blue, playful, Rare pet with two perks: XP and Credits. */
export const TEST_GENES: PetGenes = {
	colour: gene(6),
	effect: gene(1),
	mood: gene(1),
	perk1: gene(1),
	perk2: gene(2),
	size: gene(110),
	skin: gene(1),
	strength: gene(2),
};

/** A fed level 10 Seal without a name; `fields` changes it. */
export const testPet = (fields: Partial<PetCopy> = {}): PetCopy => ({
	born: new Date("2026-12-24T12:00:00Z"),
	food: 80,
	generation: 1,
	genes: TEST_GENES,
	name: "",
	parents: [],
	species: 1,
	xp: 3000,
	...fields,
});

export interface TestPet {
	id: string;
	itemId: mongoose.Types.ObjectId;
}

/** Give `player` one pet, the way an egg does; `unusual` is an effect id (#1949). */
export async function givePet(
	player: Player,
	fields: Partial<PetCopy> = {},
	unusual?: number
): Promise<TestPet> {
	const pet = testPet(fields);
	const species = petSpecies(pet.species);
	if (!species) {
		throw new Error(`no species ${pet.species}`);
	}
	return await withTransaction(async (session) => {
		const def = await ensurePetDef(species, petRarity(pet.genes), session);
		const [id] = await grantItems(player, def._id, 1, session, {
			cause: TEST_CAUSE,
			pet,
			unusual,
		});
		if (!id) {
			throw new Error("no pet granted");
		}
		return { id: String(id), itemId: def._id };
	});
}
