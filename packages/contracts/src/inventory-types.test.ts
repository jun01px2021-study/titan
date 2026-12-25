import { describe, expect, test } from "bun:test";

import { KEPT_WEAPON_ITEM_TYPE } from "../../game-contract/src/domains/items-weapons";
import { AFK_SPRITE_ITEM_TYPE } from "./afk-sprites";
import { BOUNTY_HEAD_ITEM_TYPE } from "./bounty-head-item";
import { BUILDING_TITLE_ITEM_TYPE } from "./building-titles";
import { DEATH_RAGDOLL_ITEM_TYPE } from "./death-ragdolls";
import { INVENTORY_ITEM_TYPES } from "./inventory-types";
import { ITEM_TYPE_EXPLANATIONS } from "./item-schema";
import { itemFilterType, itemTypeName } from "./item-type-names";
import { SHOP_ITEM_TYPES } from "./item-types";
import { MEDAL_ITEM_TYPE } from "./medal-items";
import { MINI_HAT_ITEM_TYPE } from "./mini-hats";
import { PET_ITEM_TYPES, PETS_PUBLIC } from "./pets";
import { PET_TITLE_ITEM_TYPE } from "./pets/title-item";
import { TITLE_ITEM_TYPE } from "./player-titles";
import {
	SHOP_CATEGORIES,
	SHOP_ITEM_CATEGORIES,
	SHOWN_SHOP_CATEGORIES,
	SHOWN_SHOP_ITEM_CATEGORIES,
} from "./shop-categories";
import {
	SITE_ITEM_TYPE,
	SITE_THEME_TYPE,
	WEBSITE_THEME_TYPE,
} from "./site-items";

/**
 * The types of the live catalogue on 23 Dec 2026 (`GET /api/items/catalog`), and
 * the Say Sounds (#1697) and Taunts (#1696) added after it.
 */
const LIVE_TYPES = [
	"AFK Sprite",
	"Art Piece",
	"Artwork",
	"Badge",
	"Battle Call",
	"Blueprint",
	"Building Title",
	"Chat Bubble",
	"Chat Dye",
	"Chemistry Set",
	"Consumable",
	"Crafting Material",
	"Custom Weapon",
	"Dead Tag",
	"Death Card",
	"Death Cry",
	"Death Ragdoll",
	"Dispenser Theme",
	"Display",
	"Emote",
	"Gravestone Message",
	"Hud Title",
	"Hunt Card",
	"Join Location",
	"Join Message",
	"Join Team Message",
	"Leave Message",
	"Limited Name Tag",
	"Medal",
	"Medic Cry",
	"Mention Sound",
	"Miscellaneous",
	"Name Dye",
	"Name Tag",
	"Other",
	"Paint Can",
	"Passive",
	"Player Title",
	"Prefix Divider",
	"REM",
	"Say Sound",
	"Site Look",
	"Spawn Music",
	"Spectator Tag",
	"Taunt",
	"Taunt Reaction",
	"Trading Card",
	"Trail",
	"Trash",
	"Ubercharge Reaction",
	"Upgrade Station Music",
	"Voice Line Message",
	"Weapon",
];

/** The entries of `types` the inventory has no filter for. */
const missing = (types: readonly string[]) =>
	types.filter((type) => !INVENTORY_ITEM_TYPES.includes(itemFilterType(type)));

describe("every item type has an inventory filter (#1547)", () => {
	test("the types of the live catalogue", () => {
		expect(missing(LIVE_TYPES)).toEqual([]);
	});

	test("everything the shop sells", () => {
		expect(missing(SHOP_ITEM_TYPES)).toEqual([]);
	});

	test("every type with an explanation", () => {
		expect(missing(Object.keys(ITEM_TYPE_EXPLANATIONS))).toEqual([]);
	});

	test("the types with a name of their own in the code", () => {
		expect(
			missing([
				AFK_SPRITE_ITEM_TYPE,
				BOUNTY_HEAD_ITEM_TYPE,
				BUILDING_TITLE_ITEM_TYPE,
				DEATH_RAGDOLL_ITEM_TYPE,
				MEDAL_ITEM_TYPE,
				MINI_HAT_ITEM_TYPE,
				...PET_ITEM_TYPES,
				PET_TITLE_ITEM_TYPE,
				SITE_ITEM_TYPE,
				SITE_THEME_TYPE,
				TITLE_ITEM_TYPE,
				WEBSITE_THEME_TYPE,
			])
		).toEqual([]);
	});

	test("a weapon kept from MvM is under Weapon (#1598)", () => {
		expect(itemFilterType(KEPT_WEAPON_ITEM_TYPE)).toBe("Weapon");
		expect(missing([KEPT_WEAPON_ITEM_TYPE])).toEqual([]);
	});

	test("each type once, and no two filters read the same", () => {
		const names = INVENTORY_ITEM_TYPES.map((type) =>
			itemTypeName(type).toLowerCase()
		);
		expect(new Set(names).size).toBe(names.length);
	});

	test("medals sit beside badges, and are not for sale", () => {
		const badge = INVENTORY_ITEM_TYPES.indexOf("Badge");
		expect(INVENTORY_ITEM_TYPES[badge + 1]).toBe(MEDAL_ITEM_TYPE);
		expect(SHOP_ITEM_CATEGORIES as readonly string[]).not.toContain(
			MEDAL_ITEM_TYPE
		);
	});

	test("eggs and pet food are for sale, pets are not (#1608)", () => {
		const sold = PET_ITEM_TYPES.filter((type) =>
			(SHOP_ITEM_CATEGORIES as readonly string[]).includes(type)
		);
		expect(sold).toEqual(["Pet Egg", "Pet Food"]);
	});

	test("players see the pet categories once pets are public (#1608)", () => {
		const hidden = SHOP_CATEGORIES.filter(
			(type) => !SHOWN_SHOP_CATEGORIES.includes(type)
		);
		expect([...hidden].sort()).toEqual(
			PETS_PUBLIC ? [] : ["Pet Egg", "Pet Food", "Pet Title"]
		);
		expect(SHOWN_SHOP_ITEM_CATEGORIES).toEqual(SHOWN_SHOP_CATEGORIES.slice(1));
	});
});
