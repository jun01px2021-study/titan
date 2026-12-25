// Every item type has a decision on how a copy may leave its owner (#2019). A new
// type fails here until someone puts it in one of the two lists. The lists are
// about the type alone: an item's own switches, its price, its title key and
// its function can close more (../market/item-rules.test.ts).
import { describe, expect, test } from "bun:test";
import { INVENTORY_ITEM_TYPES } from "@hype/contracts/inventory-types";
import type { ItemUseKind } from "@hype/contracts/item-details";
import { ITEM_TYPE_EXPLANATIONS } from "@hype/contracts/item-schema";
import { SHOP_ITEM_TYPES } from "@hype/contracts/item-types";

import { defUses } from "./item-details";

type Way = Exclude<ItemUseKind, "craft">;

/** Bought, dropped or crafted: nothing is closed. */
const FREE_TYPES: readonly string[] = [
	"AFK Sprite",
	"Art Piece",
	"Artwork",
	"Backbling",
	"Battle Call",
	"Battle Pass",
	"Blueprint",
	"Building Title",
	"Charge Reaction",
	"Chat Bubble",
	"Chat Dye",
	"Chemistry Set",
	"Chest",
	"Consumable",
	"Crafting Material",
	"Dead Tag",
	"Death Card",
	"Death Cry",
	"Death Ragdoll",
	"Description Tag",
	"Dispenser Theme",
	"Display",
	"Emote",
	"Entrance Theme",
	"Event Coin",
	"Gravestone Message",
	"Hud Title",
	"Hunt Card",
	"Join Location",
	"Join Message",
	"Join Team Message",
	"Leave Message",
	"Limited Name Tag",
	"Medic Cry",
	"Mention Sound",
	"Mini Hat",
	"Miscellaneous",
	"Name Dye",
	"Name Tag",
	"Naming Tag",
	"Other",
	"Paint Can",
	"Passive",
	"Pet Egg",
	"Pet Food",
	"Pet Title",
	"Player Title",
	"Prefix Divider",
	"Profile Theme",
	"REM",
	"Robot Head",
	"Round Music",
	"Round Start Music",
	"Say Sound",
	"Signature Name Tag",
	"Site Look",
	"Site Theme",
	"Spawn Music",
	"Spectator Tag",
	"Spray Sound",
	"Strange Count Transfer Tool",
	"Strangifier",
	"Taunt",
	"Taunt Reaction",
	"Title Resizer",
	"Trading Card",
	"Trail",
	"Trash",
	"Ubercharge Reaction",
	"Upgrade Station Music",
	"Voice Line Message",
	"Weapon",
	"Weapon Reinforcement Kit",
	"Weapon Repair Kit",
];

/** Stay with their owner: what nobody can do with one. */
const KEPT_TYPES: Readonly<Record<string, readonly Way[]>> = {
	// Staff switch trading, giving and the market off per badge.
	Badge: ["shop", "delete"],
	"Bounty Head": ["trade", "gift", "market", "shop", "delete"],
	Medal: ["trade", "gift", "market", "shop", "delete"],
	Pet: ["shop", "delete"],
};

const known = [
	...new Set<string>([
		...INVENTORY_ITEM_TYPES,
		...SHOP_ITEM_TYPES,
		...Object.keys(ITEM_TYPE_EXPLANATIONS),
	]),
].sort();

/** What nobody can do with a priced item of this type, by the rules. */
const closedFor = (type: string) =>
	defUses({ _id: "sample", name: "Sample", price: 1000, type })
		.filter(({ allowed, kind }) => kind !== "craft" && !allowed)
		.map(({ kind }) => kind as string);

describe("how a copy leaves its owner, by item type", () => {
	test("every item type is in one of the lists, and only once", () => {
		expect([...FREE_TYPES, ...Object.keys(KEPT_TYPES)].sort()).toEqual(known);
	});

	test("the rules give the answer of the lists", () => {
		const wrong = known.filter(
			(type) => closedFor(type).join() !== (KEPT_TYPES[type] ?? []).join()
		);
		expect(wrong).toEqual([]);
	});
});
