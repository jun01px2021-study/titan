// Hatching a pet egg (#1608): the egg is used up and one rolled pet comes out,
// both in one transaction, the way a chest opens. The egg leaves by a
// conditional delete, so it hatches once however often it is asked for.
import { PET_EGG_ITEM_TYPE, type PetCopy } from "@hype/contracts/pets";
import type { HatchPetResponse } from "@hype/contracts/pets/api";
import { PET_FOOD_MAX } from "@hype/contracts/pets/care";
import { petRarity, rollPetGenes } from "@hype/contracts/pets/genes";
import { EGG_SPECIES, type PetSpecies } from "@hype/contracts/pets/species";
import {
	rollUnusualPet,
	withoutSmallEffect,
} from "@hype/contracts/pets/unusual-list";
import { pick, randomFloat } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";

import { latestHold } from "../../market/item-hold";
import { InventoryError, itemNotFound } from "../errors";
import { itemRefs, recordUnboxed } from "../found";
import {
	type ClientSession,
	consumeAndRelease,
	grantItems,
	type Id,
	loadOwned,
	type Owner,
} from "../items";
import { assertNotWrapped } from "../wrapped";
import { earnedAtHatch } from "./first-mythic";
import { ownPet } from "./list";
import { ensurePetDef } from "./pet-def";

/** A pet nobody bred, just out of its egg: full, level 1 and without a name. */
const newPet = (species: PetSpecies, unusual: boolean): PetCopy => {
	const genes = rollPetGenes(randomFloat, species);
	return {
		born: new Date(),
		food: PET_FOOD_MAX,
		generation: 1,
		genes: unusual ? withoutSmallEffect(genes) : genes,
		name: "",
		parents: [],
		species: species.id,
		xp: 0,
	};
};

/** The effect of an Unusual pet (#1949), rolled apart from the genes. */
const rollEffect = () => rollUnusualPet(randomFloat);

/**
 * Use up one egg of `owner` for one pet. The odds are those of ./odds.
 * `effectOf` is there for the tests: the real roll gives one pet in a hundred
 * an effect. `joined`: the transaction of a group of eggs
 * (services/bulk-jobs/eggs.ts).
 */
export function hatchEgg(
	owner: Owner,
	eggId: Id,
	effectOf: () => number | undefined = rollEffect,
	joined?: ClientSession
): Promise<HatchPetResponse> {
	const hatch = async (session: ClientSession): Promise<HatchPetResponse> => {
		const { item, row } = await loadOwned(owner, eggId, session);
		if (item.type !== PET_EGG_ITEM_TYPE) {
			throw new InventoryError(
				400,
				"NOT_AN_EGG",
				"Only a pet egg can be hatched."
			);
		}
		assertNotWrapped(row, "hatched");
		const used = await consumeAndRelease(owner, eggId, item._id, session, {
			event: "used",
			via: "opened",
		});
		const species = pick(EGG_SPECIES);
		// After the egg is used up, so a second request never gets to a roll.
		const unusual = effectOf();
		const born = newPet(species, unusual !== undefined);
		const rarity = petRarity(born.genes);
		const pet = {
			...born,
			...(await earnedAtHatch(owner.userId, rarity, session)),
		};
		const def = await ensurePetDef(species, rarity, session);
		const ids = await grantItems(owner, def._id, 1, session, {
			cause: {
				origin: "chest",
				ref: { id: String(eggId), type: "InventoryItem" },
				sourceItemId: item._id,
			},
			heldUntil: latestHold([used]),
			pet,
			unusual,
		});
		await recordUnboxed(owner, itemRefs(ids, def._id), "web", session);
		const [id] = ids;
		const hatched = id && (await ownPet(owner.userId, id, session));
		if (!hatched) {
			throw itemNotFound();
		}
		return { eggId: String(eggId), pet: hatched };
	};
	return withTransaction(hatch, { session: joined });
}
