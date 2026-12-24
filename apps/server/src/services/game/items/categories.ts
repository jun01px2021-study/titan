// The item types for the in-game menus (`GET /item-categories`, #234): the
// website's one category list (@hype/contracts/shop-categories) with each
// type's names, backpack commands and loadout slots. Nothing here is a list of
// its own: a new type in the contracts is in the game's menus on its own.
import { itemEffectByKey } from "@hype/contracts/item-effects";
import {
	ITEM_TYPE_COMMANDS,
	itemTypeMenuLabel,
} from "@hype/contracts/item-type-menu";
import { itemTypeName } from "@hype/contracts/item-type-names";
import {
	SHOWN_SHOP_ITEM_CATEGORIES,
	type ShopCategory,
} from "@hype/contracts/shop-categories";
import { type ItemCategories, LOADOUT_SLOTS } from "@hype/game-contract";

const slotsOf = (type: ShopCategory) =>
	Object.entries(LOADOUT_SLOTS)
		.filter(([, slot]) => slot.category === type)
		.map(([key, { label }]) => ({
			key,
			label,
			text: itemEffectByKey(key) !== null,
		}));

/** The same for every player and server until the next release. */
export const ITEM_CATEGORY_LIST: ItemCategories = {
	categories: SHOWN_SHOP_ITEM_CATEGORIES.map((type) => ({
		commands: [...(ITEM_TYPE_COMMANDS[type] ?? [])],
		label: itemTypeMenuLabel(type),
		name: itemTypeName(type),
		slots: slotsOf(type),
		type,
	})),
};
