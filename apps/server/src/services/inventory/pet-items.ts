// The Pet Egg and what pets eat (#1608), as catalogue items. The ensure job
// writes these definitions retired: no shop sells them and no chest drops them,
// but a copy staff give works. They go on sale once, when pets are public.
// Existing rows (and staff edits) stay. The eggs players find while playing
// (#2001) are never on sale: they have no price, which also keeps them out of
// every random pool. Pets themselves are not here: they are never sold
// (./pets/pet-def).
import {
	PET_EGG_ITEM_TYPE,
	PET_FOOD_ITEM_TYPE,
	PETS_PUBLIC,
} from "@hype/contracts/pets";
import {
	PET_FOOD_KEYS,
	PET_FOOD_MAX,
	PET_FOODS,
	type PetFoodKey,
	petFoodFunction,
} from "@hype/contracts/pets/care";
import {
	PET_EGG_KEYS,
	PET_EGG_RARITY,
	type PetEggKey,
	petEggFunction,
	petEggImage,
	petEggName,
} from "@hype/contracts/pets/eggs";
import { mongoose, StoreItemModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** The Pet Egg: a legacy id clear of every other item in the code. */
export const PET_EGG_ID = 14_200;

/** Cents for one point of food: a full pet costs 4 credits and lasts 8 hours. */
export const PET_FOOD_POINT_PRICE = 4;

/** Priced with the Trails and the Dud Nuke, at twice a Golden Key. */
const PET_EGG: CatalogItemDef = {
	description:
		"Hatches into one random pet. The species, the rarity and the looks are down to luck, and you see the odds before you hatch it.",
	function: "",
	image: "art/items/pet-egg.webp",
	legacyId: PET_EGG_ID,
	name: "Pet Egg",
	price: 9999,
	quality: "Rare",
	type: PET_EGG_ITEM_TYPE,
};

/** The id and first words of each food. Never reuse an id. */
const FOOD_ROWS: Readonly<Record<PetFoodKey, readonly [number, string]>> = {
	banana: [14_201, "The first one is already gone."],
	bread: [14_202, "Plain, and never teleported."],
	dalokohs: [14_203, "Chocolate that needs strong teeth."],
	fishcake: [14_204, "Mostly fish. Hardly a cake."],
	robo_sandvich: [14_205, "Extra oil, no olive."],
	sandvich: [14_206, "Share it, for once."],
	steak: [14_207, "Rare, and worth sitting still for."],
};

const food = (key: PetFoodKey): CatalogItemDef => {
	const { fill, name } = PET_FOODS[key];
	const [legacyId, words] = FOOD_ROWS[key];
	return {
		description: `${words} Feed it to a pet: it fills ${fill} of ${PET_FOOD_MAX}, and half as much again if it is the pet's favourite food.`,
		function: petFoodFunction(key),
		image: `art/items/pet-food-${key.replaceAll("_", "-")}.webp`,
		legacyId,
		name,
		price: fill * PET_FOOD_POINT_PRICE,
		quality: "Common",
		type: PET_FOOD_ITEM_TYPE,
	};
};

export const PET_ITEMS: readonly CatalogItemDef[] = [
	PET_EGG,
	...PET_FOOD_KEYS.map(food),
];

/** The id and last words of each found egg. Never reuse an id. */
const EGG_ROWS: Readonly<Record<PetEggKey, readonly [number, string]>> = {
	common: [14_208, "Even this one can hold something great."],
	epic: [14_211, "Something in there has an engine."],
	legendary: [14_212, "It is heavier than it looks, and it looks heavy."],
	mythic: [14_213, "Whatever is in there knocks back."],
	rare: [14_210, "It is warm, and it hums."],
	uncommon: [14_209, "Somebody painted it with care."],
};

const foundEgg = (key: PetEggKey): CatalogItemDef => {
	const [legacyId, words] = EGG_ROWS[key];
	return {
		description: `Found while playing. Hatches into one random pet from the pool of ${petEggName(key)}s, and you see the pool and the odds before you hatch it. ${words}`,
		function: petEggFunction(key),
		image: petEggImage(key),
		legacyId,
		name: petEggName(key),
		price: 0,
		quality: PET_EGG_RARITY[key],
		type: PET_EGG_ITEM_TYPE,
	};
};

/** The eggs players find: never retired, never sold. */
export const FOUND_EGGS: readonly CatalogItemDef[] = PET_EGG_KEYS.map(foundEgg);

/** Adds the egg and the foods the catalog is missing, not on sale yet. */
export const ensurePetItems = (
	items: readonly CatalogItemDef[] = PET_ITEMS
): Promise<number> => {
	const retiredAt = new Date();
	return ensureReleasedItems(items.map((item) => ({ ...item, retiredAt })));
};

/** `data_migrations` marker: the egg and the foods went on sale. */
export const PET_ITEMS_ON_SALE_ID = "pet-items-on-sale-1608";

const markers = () =>
	mongoose.connection.collection<{ _id: string; at: Date; changed: number }>(
		"data_migrations"
	);

/**
 * Puts the egg and the foods on sale when pets are public. It runs once: what
 * staff retire afterwards stays retired. Returns how many went on sale.
 */
export async function putPetItemsOnSaleOnce(
	open: boolean = PETS_PUBLIC
): Promise<number> {
	if (!open) {
		return 0;
	}
	return await withTransaction(async (session) => {
		const done = await markers().findOne(
			{ _id: PET_ITEMS_ON_SALE_ID },
			{ session }
		);
		if (done) {
			return 0;
		}
		const { modifiedCount } = await StoreItemModel.updateMany(
			{
				legacyId: { $in: PET_ITEMS.map((item) => item.legacyId) },
				retiredAt: { $ne: null },
			},
			{ $unset: { retiredAt: 1 } },
			{ session }
		);
		await markers().insertOne(
			{ _id: PET_ITEMS_ON_SALE_ID, at: new Date(), changed: modifiedCount },
			{ session }
		);
		return modifiedCount;
	});
}

/** What the ensure job runs: every pet item is there, the sold ones on sale. */
export const releasePetItems = async (): Promise<number> =>
	(await ensurePetItems()) +
	(await ensureReleasedItems(FOUND_EGGS)) +
	(await putPetItemsOnSaleOnce());
