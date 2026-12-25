// Worn pets for the game suites (#1608): pets with one strong perk, put on a
// player who joined, and the note that they are playing.
import { PET_SLOT_ID, type PetCopy } from "@hype/contracts/pets";
import {
	PET_PERKS,
	type PetGenes,
	type PetPerk,
} from "@hype/contracts/pets/genes";
import {
	GamePlayerStateModel,
	InventoryItemModel,
	ProfileModel,
} from "@hype/db";

import type { Player } from "../../inventory/history-test-helpers";
import { equipItem } from "../../inventory/loadout";
import {
	givePet,
	TEST_GENES,
	type TestPet,
} from "../../inventory/pets/testing";
import { activePet } from "../../inventory/pets/worn";

/** What the one perk of `onePerk` is worth on a fed level 10 pet: 10 %. */
export const ONE_PERK_TENTHS = 100;

const gene = (shown: number) => ({ hidden: [0, 0] as [number, number], shown });

/** The genes of a Mythic pet with only `perk`. */
export const onePerk = (perk: PetPerk): PetGenes => ({
	...TEST_GENES,
	perk1: gene(PET_PERKS.indexOf(perk) + 1),
	perk2: gene(0),
	strength: gene(5),
});

/** A player who joined, as the inventory takes them. */
export async function playerOf(steamId: string): Promise<Player> {
	const profile = await ProfileModel.findOne({ steamId }).lean();
	if (!profile) {
		throw new Error(`${steamId} has not joined`);
	}
	return {
		name: profile.name,
		steamId,
		userId: profile.userId as Player["userId"],
	};
}

/** Give `steamId` a pet and put it on; `unusual` is an effect id (#1949). */
export async function wearPet(
	steamId: string,
	fields: Partial<PetCopy> = {},
	unusual?: number
): Promise<TestPet> {
	const player = await playerOf(steamId);
	const pet = await givePet(player, fields, unusual);
	await equipItem(player, pet.id, 0, PET_SLOT_ID);
	return pet;
}

/** The pet of a copy as it is stored. */
export async function storedPet(id: string) {
	const row = await InventoryItemModel.findById(id).lean();
	return { food: row?.pet?.food ?? -1, xp: row?.pet?.xp ?? -1 };
}

/** Note that `steamId` played with their pet at `at`, as a playtime report does. */
export async function playedAt(steamId: string, at: Date): Promise<void> {
	const petId = await activePet((await playerOf(steamId)).userId);
	await GamePlayerStateModel.updateOne(
		{ steamId },
		{
			$set: {
				"accrual.petActiveAt": at.getTime(),
				"accrual.petActiveId": String(petId),
			},
		},
		{ upsert: true }
	);
}

/** The accrual of a player, by key. */
export async function accrualOf(
	steamId: string
): Promise<Record<string, number>> {
	const state = await GamePlayerStateModel.findOne({ steamId }).lean<{
		accrual?: Record<string, number>;
	}>();
	return state?.accrual ?? {};
}
