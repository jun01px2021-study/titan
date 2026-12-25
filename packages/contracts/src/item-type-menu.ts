// What the in-game backpack needs of an item type besides its name (#234): the
// chat commands that open the backpack on it, and its line in the backpack's
// type list. The types are SHOP_ITEM_CATEGORIES (./shop-categories); the game
// reads both from `GET /api/game/v1/item-categories`, so a new type and its
// commands need no change in titan-items.
import { itemTypeName, itemTypePlural } from "./item-type-names";
import { pluralName } from "./plural";
import type { ShopCategory } from "./shop-categories";

/**
 * Chat commands that open the backpack on one type, without the "!" (the
 * server registers `sm_<command>`). A type without an entry is only in the
 * type list. titan-items registers a command that no other plugin has.
 */
export const ITEM_TYPE_COMMANDS: Readonly<
	Partial<Record<ShopCategory, readonly string[]>>
> = {
	Badge: ["bad", "badge", "badges"],
	"Battle Call": ["bca"],
	"Charge Reaction": ["cr"],
	"Chat Bubble": ["allbubbles"],
	"Chat Dye": ["cd"],
	Consumable: ["consumables"],
	"Death Cry": ["dc"],
	"Dispenser Theme": ["dt"],
	Emote: ["em", "emote", "emotes"],
	"Join Location": ["joinlocations"],
	"Medic Cry": ["mc"],
	"Mention Sound": ["mentionsounds"],
	Miscellaneous: ["misc", "miscellaneous"],
	"Name Dye": ["nd"],
	"Name Tag": ["nt"],
	Passive: ["passive"],
	REM: ["rem", "rems"],
	Trail: ["trail", "trails"],
	"Ubercharge Reaction": ["ur"],
	"Voice Line Message": ["voicemessages"],
	Weapon: ["wep"],
};

/** Lines of the type list that are not the plain plural of the type's name. */
const MENU_LABELS: Readonly<Partial<Record<ShopCategory, string>>> = {
	"Dead Tag": "*DEAD* Tags",
	"Pet Food": "Pet Food",
	REM: "Round End Music",
	Trash: "Trash",
};

/** The type in a list of types: "Battle Call" -> "Battle Cries". */
export const itemTypeMenuLabel = (type: ShopCategory): string =>
	MENU_LABELS[type] ?? itemTypePlural(type, pluralName(itemTypeName(type)));
