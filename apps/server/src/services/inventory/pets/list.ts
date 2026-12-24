// The pets a player has (#1608), for the website and for the !pet menu in
// game, and one pet for everyone. Wrapped presents and species that are no
// more are left out everywhere.
import {
	type OwnPet,
	PETS_PER_PAGE,
	type PetsResponse,
	type PetView,
} from "@hype/contracts/pets/api";
import { petHunger } from "@hype/contracts/pets/care";
import { petRarity } from "@hype/contracts/pets/genes";
import { petLevel } from "@hype/contracts/pets/perks";
import { InventoryItemModel, StoreItemModel } from "@hype/db";
import { PETS_LIST_MAX, type PlayerPets } from "@hype/game-contract";

import type { ClientSession, Id, StoreItemDoc } from "../items";
import { petStock } from "./stock";
import { ownPetView, PET_ROW_FIELDS, type PetRow, petView } from "./views";
import { activePet, livePets, pickedPet } from "./worn";

/** The worn pet, when its copy is still there and theirs. */
const wornRow = async (
	userId: Id,
	wornId: Id | null
): Promise<PetRow | null> =>
	wornId
		? await InventoryItemModel.findOne(
				livePets({ _id: wornId, userId }),
				PET_ROW_FIELDS
			).lean<PetRow>()
		: null;

const itemsOf = async (rows: readonly PetRow[]) =>
	new Map(
		(
			await StoreItemModel.find({
				_id: { $in: rows.map((row) => row.itemId) },
			}).lean<StoreItemDoc[]>()
		).map((item) => [String(item._id), item])
	);

/** Rows with their catalogue items, as their owner sees them. */
async function ownViews(
	rows: readonly PetRow[],
	worn: string
): Promise<OwnPet[]> {
	const items = await itemsOf(rows);
	return rows.flatMap((row) => {
		const item = items.get(String(row.itemId));
		return (item && ownPetView(row, item, String(row._id) === worn)) || [];
	});
}

/** One page of a player's own pets, the worn one, and what they can feed and hatch. */
export async function myPets(userId: Id, page: number): Promise<PetsResponse> {
	const filter = livePets({ userId });
	const [wornId, total, stock] = await Promise.all([
		activePet(userId),
		InventoryItemModel.countDocuments(filter),
		petStock(userId),
	]);
	const [rows, wornOne] = await Promise.all([
		InventoryItemModel.find(filter, PET_ROW_FIELDS)
			.sort({ "pet.xp": -1, _id: 1 })
			.skip((page - 1) * PETS_PER_PAGE)
			.limit(PETS_PER_PAGE)
			.lean<PetRow[]>(),
		wornRow(userId, wornId),
	]);
	const worn = String(wornId ?? "");
	const [pets, wornViews] = await Promise.all([
		ownViews(rows, worn),
		ownViews(wornOne ? [wornOne] : [], worn),
	]);
	return {
		...stock,
		page,
		pages: Math.max(1, Math.ceil(total / PETS_PER_PAGE)),
		pets,
		total,
		worn: wornViews[0] ?? null,
	};
}

/** The !pet menu: the worn pet first, then the highest level, at most PETS_LIST_MAX. */
export async function gamePets(
	userId: Id,
	preset: number
): Promise<PlayerPets> {
	const [wornId, { foods }] = await Promise.all([
		pickedPet(userId, preset),
		petStock(userId),
	]);
	const [worn, rest] = await Promise.all([
		wornRow(userId, wornId),
		InventoryItemModel.find(
			livePets({ _id: { $ne: wornId }, userId }),
			PET_ROW_FIELDS
		)
			.sort({ "pet.xp": -1, _id: 1 })
			.limit(PETS_LIST_MAX)
			.lean<PetRow[]>(),
	]);
	const rows = worn ? [worn, ...rest] : rest;
	return {
		foods: foods.map(({ count, key, name }) => ({ count, key, name })),
		pets: rows.slice(0, PETS_LIST_MAX).map(({ _id, pet }) => ({
			copy: String(_id),
			equipped: String(_id) === String(wornId),
			hunger: petHunger(pet.food),
			level: petLevel(pet.xp),
			name: pet.name,
			rarity: petRarity(pet.genes),
			species: pet.species,
		})),
	};
}

/** One pet and its owner's user id, for the public page; null when there is none. */
export async function publicPet(
	id: string
): Promise<{ pet: PetView; userId: Id } | null> {
	const row = await InventoryItemModel.findOne(livePets({ _id: id }), {
		...PET_ROW_FIELDS,
		userId: 1,
	}).lean<PetRow & { userId: Id }>();
	if (!row) {
		return null;
	}
	const item = (await itemsOf([row])).get(String(row.itemId));
	const pet = item && petView(row, item);
	return pet ? { pet, userId: row.userId } : null;
}

/** One pet of `userId` as they see it, read in the caller's transaction. */
export async function ownPet(
	userId: Id,
	id: Id,
	session: ClientSession
): Promise<OwnPet | null> {
	const row = await InventoryItemModel.findOne(
		livePets({ _id: id, userId }),
		PET_ROW_FIELDS,
		{ session }
	).lean<PetRow>();
	if (!row) {
		return null;
	}
	const item = await StoreItemModel.findById(row.itemId, null, {
		session,
	}).lean<StoreItemDoc>();
	const worn = await activePet(userId, session);
	return item && ownPetView(row, item, String(worn) === String(row._id));
}
