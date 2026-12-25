// The two tools of Strange items (#1358, ./strange): a Strangifier makes a copy
// Strange, a Strange Count Transfer Tool moves the kills of one copy to another
// copy of the same item. The old collectables called "Strangifier" are of the
// type "Miscellaneous" and do nothing; these are types of their own.
import { AFK_SPRITE_ITEM_TYPE } from "./afk-sprites";
import { BUILDING_TITLE_ITEM_TYPE } from "./building-titles";
import { DEATH_RAGDOLL_ITEM_TYPE } from "./death-ragdolls";
import { itemEffectOf } from "./item-effects";
import { TITLE_ITEM_TYPE } from "./player-titles";

export const STRANGE_TOOL_KINDS = ["strangifier", "transfer"] as const;
export type StrangeToolKind = (typeof STRANGE_TOOL_KINDS)[number];

export interface StrangeToolDef {
	/** `StoreItem.function` of the tool. */
	function: string;
	/** `StoreItem.type` of the tool. */
	type: string;
}

export const STRANGE_TOOLS: Readonly<Record<StrangeToolKind, StrangeToolDef>> =
	{
		strangifier: { function: "strangifier", type: "Strangifier" },
		transfer: {
			function: "strange-transfer",
			type: "Strange Count Transfer Tool",
		},
	};

/** Which of the two tools an item type is, or null when it is neither. */
export const strangeToolKind = (
	type: string | null | undefined
): StrangeToolKind | null =>
	STRANGE_TOOL_KINDS.find((kind) => STRANGE_TOOLS[kind].type === type) ?? null;

/**
 * The types that can be Strange besides name tags and the text items: every
 * type with a loadout slot, because kills count while the copy is equipped. Not
 * "Consumable", which is gone after use, and not "Weapon": a kill batch does not
 * say which weapon made the kill.
 */
export const STRANGEABLE_TYPES: ReadonlySet<string> = new Set([
	AFK_SPRITE_ITEM_TYPE,
	"Backbling",
	"Badge",
	"Battle Call",
	BUILDING_TITLE_ITEM_TYPE,
	"Charge Reaction",
	"Chat Dye",
	"Death Cry",
	DEATH_RAGDOLL_ITEM_TYPE,
	"Dispenser Theme",
	"Emote",
	"Entrance Theme",
	"Medal",
	"Medic Cry",
	"Mention Sound",
	"Mini Hat",
	"Name Dye",
	"Pet",
	"REM",
	"Round Music",
	"Round Start Music",
	"Spawn Music",
	"Spray Sound",
	"Taunt Reaction",
	TITLE_ITEM_TYPE,
	"Trail",
	"Ubercharge Reaction",
	"Upgrade Station Music",
]);

/** Can an item of this type be Strange? */
export const isStrangeableItemType = (
	type: string | null | undefined
): boolean =>
	Boolean(type) &&
	(STRANGEABLE_TYPES.has(type ?? "") ||
		(type ?? "").includes("Name Tag") ||
		itemEffectOf(type) !== null);
