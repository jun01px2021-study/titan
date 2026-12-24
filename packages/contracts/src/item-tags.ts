// Naming Tag and Description Tag (#1358): tool items that write a player's own
// name or text on one copy, like TF2's Name Tag and Description Tag. The item
// type "Name Tag" was taken (a tag in front of your name in chat), so the tool
// is a "Naming Tag"; no type here may contain the words "Name Tag", which many
// places test for. The text is stored on the copy (`InventoryItem.customName`
// and `customText`), shown in quotes everywhere, and next to it the real name,
// so a renamed item never passes for another one in a trade.
//
// No zod here: client components and the item models read this file.
import { plainText } from "./colour-codes";
import { PET_ITEM_TYPES } from "./pets";

export const ITEM_TAG_KINDS = ["name", "description"] as const;
export type ItemTagKind = (typeof ITEM_TAG_KINDS)[number];

/** Where a tag's text is on a copy: in the database and in every API answer. */
export type ItemTagField = "customName" | "customText";

export interface ItemTagDef {
	field: ItemTagField;
	/** `StoreItem.function` of the tool. */
	function: string;
	/** Longest text in characters, the same as in TF2. */
	maxLength: number;
	/** Last part of its route: /api/inventory/items/:id/<path>. */
	path: string;
	/** `StoreItem.type` of the tool, and its name in the shop. */
	type: string;
}

export const ITEM_TAGS: Readonly<Record<ItemTagKind, ItemTagDef>> = {
	description: {
		field: "customText",
		function: "item-description",
		maxLength: 80,
		path: "custom-description",
		type: "Description Tag",
	},
	name: {
		field: "customName",
		function: "item-name",
		maxLength: 40,
		path: "custom-name",
		type: "Naming Tag",
	},
};

/** Which tag an item type is, or null when it is neither. */
export const itemTagKind = (
	type: string | null | undefined
): ItemTagKind | null =>
	ITEM_TAG_KINDS.find((kind) => ITEM_TAGS[kind].type === type) ?? null;

/** A text a player wrote on an item, as it is shown: in quotes, like TF2. */
export const quoted = (text: string): string => `"${text}"`;

/** The name of a copy: the one its owner wrote, in quotes, or its own. */
export const namedOr = (
	name: string,
	customName: string | null | undefined
): string => (customName ? quoted(customName) : name);

/** "Item: Party Hat": what a renamed copy really is. */
export const realNameLine = (name: string): string =>
	`Item: ${plainText(name)}`;

/**
 * Types that are used up, opened or only held: a name on them would be gone
 * with the item, or is not theirs to have (the tools themselves).
 */
const NOT_TAGGABLE: ReadonlySet<string> = new Set([
	"Art Piece",
	"Battle Pass",
	"Blueprint",
	"Consumable",
	"Event Coin",
	"Miscellaneous",
	"Paint Can",
	// The tools of Strange items (./strange-tools).
	"Strange Count Transfer Tool",
	"Strangifier",
	"Title Resizer",
	"Trading Card",
	"Trash",
	"Weapon Reinforcement Kit",
	"Weapon Repair Kit",
	// A pet has a name of its own (#1608); food and eggs are used up.
	...PET_ITEM_TYPES,
	...ITEM_TAG_KINDS.map((kind) => ITEM_TAGS[kind].type),
]);
const CHEST_RE = /\bchest\b/i;

/** Can a Naming Tag or a Description Tag be used on an item of this type? */
export const isTaggableItemType = (type: string | null | undefined): boolean =>
	Boolean(type) && !NOT_TAGGABLE.has(type ?? "") && !CHEST_RE.test(type ?? "");
