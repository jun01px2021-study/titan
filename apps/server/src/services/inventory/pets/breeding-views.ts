// What the site shows of breeding (#2017): the egg that waits, which pets can be
// a partner, the odds of a pair before it is paid, and the family of a pet.
import {
	PET_BREEDING_HOURS,
	PET_MUTATION_PCT,
	petBreedingPrice,
	petNoPair,
	petNotReady,
	youngRarityPct,
	youngUnusualPct,
} from "@hype/contracts/pets/breeding";
import {
	type BredEgg,
	PET_PARTNERS_LISTED,
	type PetBreedingOddsResponse,
	type PetFamilyResponse,
	type PetPartnersResponse,
} from "@hype/contracts/pets/breeding-api";
import { petGender } from "@hype/contracts/pets/gender";
import { PET_RARITIES } from "@hype/contracts/pets/genes";
import { PET_LITTER_LIMIT, PET_REST_DAYS } from "@hype/contracts/pets/rest";
import { petSpecies } from "@hype/contracts/pets/species";
import { InventoryItemModel, PetBreedingModel } from "@hype/db";

import { itemNotFound } from "../errors";
import type { ClientSession, Id } from "../items";
import {
	type BredPetRow,
	type EggRow,
	familyPet,
	growingEgg,
	isNumbered,
	type NumberedPet,
	petNames,
} from "./bred-pets";
import { petParentOf } from "./breeding-rules";
import { ownViews } from "./list";
import { PET_ROW_FIELDS, type PetRow } from "./views";
import { activePet, livePets } from "./worn";

/** Pets one look for partners goes through, the highest level first. */
const PARTNERS_SEARCHED = 2000;

export async function bredEggView(
	{ _id, paidAt, parents, price, readyAt }: EggRow,
	session?: ClientSession
): Promise<BredEgg> {
	const names = await petNames(
		parents.map(({ serial }) => serial),
		session
	);
	return {
		id: String(_id),
		paidAt: paidAt.toISOString(),
		parents: parents.flatMap((parent) => familyPet(parent, names)),
		price,
		readyAt: readyAt.toISOString(),
	};
}

/** The egg that waits for `userId`, or null. */
export async function myBredEgg(userId: Id): Promise<BredEgg | null> {
	const egg = await growingEgg(userId);
	return egg && (await bredEggView(egg));
}

/** The pets of `userId` of the other gender than `petId`, those that can now first. */
export async function petPartners(
	userId: Id,
	petId: string,
	now = new Date()
): Promise<PetPartnersResponse> {
	const [row, rows, wornId] = await Promise.all([
		InventoryItemModel.findOne(
			livePets({ _id: petId, userId }),
			PET_ROW_FIELDS
		).lean<PetRow>(),
		InventoryItemModel.find(livePets({ userId }), PET_ROW_FIELDS)
			.sort({ "pet.xp": -1, _id: 1 })
			.limit(PARTNERS_SEARCHED)
			.lean<PetRow[]>(),
		activePet(userId),
	]);
	if (!(row && isNumbered(row))) {
		throw itemNotFound();
	}
	const own = petParentOf(row);
	const others = rows
		.filter(isNumbered)
		.filter((other) => petGender(other.pet) !== own.gender)
		.map((other) => {
			const parent = petParentOf(other);
			return {
				partner: other,
				reason: petNoPair(own, parent) ?? petNotReady(parent, now),
			};
		});
	const listed = [
		...others.filter(({ reason }) => reason === null),
		...others.filter(({ reason }) => reason !== null),
	].slice(0, PET_PARTNERS_LISTED);
	const views = new Map(
		(
			await ownViews(
				userId,
				[row, ...listed.map((one) => one.partner)],
				String(wornId ?? "")
			)
		).map((view) => [view.id, view])
	);
	const pet = views.get(String(row._id));
	if (!pet) {
		throw itemNotFound();
	}
	return {
		partners: listed.flatMap(({ partner, reason }) => {
			const view = views.get(String(partner._id));
			return view ? [{ pet: view, reason }] : [];
		}),
		pet,
		reason: petNotReady(own, now),
	};
}

/** What a litter of these two costs and gives, from the numbers of the roll. */
export function breedingOdds(
	pair: readonly [NumberedPet, NumberedPet]
): PetBreedingOddsResponse {
	const [a, b] = pair.map(({ pet, unusual }) => {
		const species = petSpecies(pet.species);
		if (!species) {
			throw itemNotFound();
		}
		return { genes: pet.genes, species, unusual };
	});
	if (!(a && b)) {
		throw itemNotFound();
	}
	const rarities = youngRarityPct([a, b]);
	const kinds =
		a.species.id === b.species.id ? [a.species] : [a.species, b.species];
	return {
		hours: PET_BREEDING_HOURS,
		mutationPct: PET_MUTATION_PCT,
		price: petBreedingPrice(a.genes, b.genes),
		rarities: PET_RARITIES.map((rarity) => ({
			chancePct: rarities[rarity],
			rarity,
		})),
		restDays: pair.map(({ pet }) => PET_REST_DAYS[pet.litters ?? 0] ?? null),
		species: kinds.map(({ id, name }) => ({
			chancePct: 100 / kinds.length,
			id,
			name,
		})),
		unusualPct: youngUnusualPct([a, b]),
	};
}

/**
 * The parents, grandparents and young of the pet with this serial. None for a
 * wrapped one: they would tell what is in the present.
 */
export async function petFamily(serial: number): Promise<PetFamilyResponse> {
	const parentsOf = async (serials: readonly number[]) =>
		new Map(
			(
				await PetBreedingModel.find(
					{ "young.serial": { $in: serials } },
					{ parents: 1, "young.serial": 1 }
				).lean<{ parents: BredPetRow[]; young: { serial: number } }[]>()
			).map((litter) => [litter.young.serial, litter.parents])
		);
	const [present, own, litters] = await Promise.all([
		InventoryItemModel.exists({ serial, wrap: { $ne: null } }),
		parentsOf([serial]),
		PetBreedingModel.find(
			{ "parents.serial": serial, state: "hatched" },
			{ young: 1 }
		)
			.sort({ hatchedAt: 1 })
			.limit(PET_LITTER_LIMIT)
			.lean<{ young?: BredPetRow | null }[]>(),
	]);
	if (present) {
		return { parents: [], young: [] };
	}
	const parents = own.get(serial) ?? [];
	const older = await parentsOf(parents.map((one) => one.serial));
	const young = litters.flatMap((litter) => litter.young ?? []);
	const all = [...parents, ...[...older.values()].flat(), ...young];
	const names = await petNames(all.map((one) => one.serial));
	return {
		parents: parents.flatMap((parent) =>
			familyPet(parent, names).map((pet) => ({
				parents: (older.get(parent.serial) ?? []).flatMap((one) =>
					familyPet(one, names)
				),
				pet,
			}))
		),
		young: young.flatMap((one) => familyPet(one, names)),
	};
}
