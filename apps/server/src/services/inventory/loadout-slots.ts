// Loadout presets and slots (loadout.php): what can be equipped where.
// Split out of catalog.ts, which re-exports every name here.
import {
	AFK_SPRITE_ITEM_TYPE,
	AFK_SPRITE_SLOT_ID,
	AFK_SPRITE_SLOT_LABEL,
} from "@hype/contracts/afk-sprites";
import {
	BACKBLING_ITEM_TYPE,
	BACKBLING_SLOT_ID,
} from "@hype/contracts/backblings";
import {
	BUILDING_TITLE_ITEM_TYPE,
	BUILDING_TITLE_SLOT_ID,
} from "@hype/contracts/building-titles";
import {
	DEATH_RAGDOLL_ITEM_TYPE,
	DEATH_RAGDOLL_SLOT_ID,
	DEATH_RAGDOLL_SLOT_LABEL,
	KILL_RAGDOLL_SLOT_ID,
	KILL_RAGDOLL_SLOT_LABEL,
} from "@hype/contracts/death-ragdolls";
import {
	ENTRANCE_THEME_ITEM_TYPE,
	ENTRANCE_THEME_SLOT_ID,
	SPRAY_SOUND_ITEM_TYPE,
	SPRAY_SOUND_SLOT_ID,
} from "@hype/contracts/entrance-spray-sounds";
import { ITEM_EFFECT_SLOTS, itemEffectOf } from "@hype/contracts/item-effects";
import { MEDAL_ITEM_TYPE } from "@hype/contracts/medal-items";
import {
	MENTION_SOUND_ITEM_TYPE,
	MENTION_SOUND_SLOT_ID,
} from "@hype/contracts/mention-sounds";
import {
	BUILDING_HAT_SLOT_IDS,
	BUILDING_HAT_SLOT_LABEL,
	isMiniHatSlot,
	MINI_HAT_ITEM_TYPE,
	PET_HAT_SLOT_IDS,
	PET_HAT_SLOT_LABEL,
} from "@hype/contracts/mini-hats";
import {
	PET_ITEM_TYPE,
	PET_SLOT_ID,
	PET_SLOT_LABEL,
	PETS_PUBLIC,
} from "@hype/contracts/pets";
import {
	TITLE_ITEM_TYPE,
	TITLE_SLOT_ID,
	TITLE_SLOT_KEY,
} from "@hype/contracts/player-titles";
import {
	ROUND_MUSIC_ITEM_TYPE,
	ROUND_MUSIC_SLOT_ID,
	ROUND_START_MUSIC_ITEM_TYPE,
	ROUND_START_MUSIC_SLOT_ID,
} from "@hype/contracts/round-music";
import {
	BADGE_SLOT_ID,
	isWornMedal,
	WORN_MEDAL_SLOT_ID,
	WORN_MEDAL_SLOT_LABEL,
} from "@hype/contracts/worn-medals";

export { LOADOUT_PRESETS, presetLetter } from "@hype/contracts/loadout-presets";

export interface LoadoutSlotDef {
	/** Substring matched against item_type for the picker (legacy `LIKE %category%`). */
	category: string;
	group: string;
	label: string;
	slot: number;
}

const multi = (
	group: string,
	label: string,
	category: string,
	slots: readonly number[]
): LoadoutSlotDef[] =>
	slots.map((slot, i) => ({
		category,
		group,
		label: `${label} ${i + 1}`,
		slot,
	}));

/**
 * The title slot (#945): the one title a player shows (chat tag, level HUD,
 * the chip next to their name on the site). Only "Player Title" items fit
 * it (`fitsSlot`); it is never random, and an empty slot shows no title.
 */
export const TITLE_SLOT_DEF: LoadoutSlotDef & { key: string } = {
	category: TITLE_ITEM_TYPE,
	group: "Name",
	key: TITLE_SLOT_KEY,
	label: "Title",
	slot: TITLE_SLOT_ID,
};

/** Every loadout slot (loadout.php), in display order. */
export const LOADOUT_SLOTS: LoadoutSlotDef[] = [
	...multi(
		"Consumables",
		"Consumable",
		"Consumable",
		[1, 17, 25, 26, 27, 28, 29, 30]
	),
	// Takes every medal too (`itemFitsSlot`), but never a random one (#769).
	{
		category: "Badge",
		group: "Cosmetics",
		label: "Badge",
		slot: BADGE_SLOT_ID,
	},
	{ category: "Trail", group: "Cosmetics", label: "Trail", slot: 16 },
	{
		category: "Dispenser Theme",
		group: "Cosmetics",
		label: "Dispenser Music",
		slot: 22,
	},
	{
		category: "Spawn Music",
		group: "Cosmetics",
		label: "Spawn Music",
		slot: 78,
	},
	{
		category: "Upgrade Station Music",
		group: "Cosmetics",
		label: "Upgrade Station Music",
		slot: 81,
	},
	// For everyone when a round starts, and for the owner while it runs (#305).
	{
		category: ROUND_START_MUSIC_ITEM_TYPE,
		group: "Cosmetics",
		label: ROUND_START_MUSIC_ITEM_TYPE,
		slot: ROUND_START_MUSIC_SLOT_ID,
	},
	{
		category: ROUND_MUSIC_ITEM_TYPE,
		group: "Cosmetics",
		label: ROUND_MUSIC_ITEM_TYPE,
		slot: ROUND_MUSIC_SLOT_ID,
	},
	// How a body looks (#1485): the owner's own, and of the players they kill.
	{
		category: DEATH_RAGDOLL_ITEM_TYPE,
		group: "Cosmetics",
		label: DEATH_RAGDOLL_SLOT_LABEL,
		slot: DEATH_RAGDOLL_SLOT_ID,
	},
	{
		category: DEATH_RAGDOLL_ITEM_TYPE,
		group: "Cosmetics",
		label: KILL_RAGDOLL_SLOT_LABEL,
		slot: KILL_RAGDOLL_SLOT_ID,
	},
	// Over the owner's head while they are AFK (#1435); empty = the moon.
	{
		category: AFK_SPRITE_ITEM_TYPE,
		group: "Cosmetics",
		label: AFK_SPRITE_SLOT_LABEL,
		slot: AFK_SPRITE_SLOT_ID,
	},
	// The pet that follows the owner (#1608): always one exact copy.
	{
		category: PET_ITEM_TYPE,
		group: "Cosmetics",
		label: PET_SLOT_LABEL,
		slot: PET_SLOT_ID,
	},
	// The level medal on the character (#204): level medals only (`slotsForItem`).
	{
		category: MEDAL_ITEM_TYPE,
		group: "Cosmetics",
		label: WORN_MEDAL_SLOT_LABEL,
		slot: WORN_MEDAL_SLOT_ID,
	},
	// On the owner's back, on every class (#332).
	{
		category: BACKBLING_ITEM_TYPE,
		group: "Cosmetics",
		label: BACKBLING_ITEM_TYPE,
		slot: BACKBLING_SLOT_ID,
	},
	// Up to three on the pet and three on each building (#1998): exact copies.
	...multi(
		"Pet Hats",
		PET_HAT_SLOT_LABEL,
		MINI_HAT_ITEM_TYPE,
		PET_HAT_SLOT_IDS
	),
	...multi(
		"Building Hats",
		BUILDING_HAT_SLOT_LABEL,
		MINI_HAT_ITEM_TYPE,
		BUILDING_HAT_SLOT_IDS
	),
	// Sounds of the owner's entrance (#303) and sprays (#306).
	{
		category: ENTRANCE_THEME_ITEM_TYPE,
		group: "Reactions",
		label: ENTRANCE_THEME_ITEM_TYPE,
		slot: ENTRANCE_THEME_SLOT_ID,
	},
	{
		category: SPRAY_SOUND_ITEM_TYPE,
		group: "Reactions",
		label: SPRAY_SOUND_ITEM_TYPE,
		slot: SPRAY_SOUND_SLOT_ID,
	},
	// What the owner hears when somebody mentions them (#2013).
	{
		category: MENTION_SOUND_ITEM_TYPE,
		group: "Reactions",
		label: MENTION_SOUND_ITEM_TYPE,
		slot: MENTION_SOUND_SLOT_ID,
	},
	{
		category: "Taunt Reaction",
		group: "Reactions",
		label: "Taunt Music",
		slot: 8,
	},
	{
		category: "Ubercharge Reaction",
		group: "Reactions",
		label: "Ubercharge Music",
		slot: 9,
	},
	{
		category: "Charge Reaction",
		group: "Reactions",
		label: "Charge Reaction",
		slot: 23,
	},
	{ category: "Death Cry", group: "Cries", label: "Death Cry", slot: 15 },
	{ category: "Medic Cry", group: "Cries", label: "Medic Call", slot: 7 },
	{ category: "Name Tag", group: "Name", label: "Name Tag", slot: 3 },
	// The tag after the name (@hype/contracts/name-tags): any name tag fits
	// either slot, and one item is never worn in both (loadout.ts).
	{
		category: "Name Tag",
		group: "Name",
		label: "Name Tag (after name)",
		slot: 60,
	},
	{ category: "Name Dye", group: "Name", label: "Name Paint", slot: 4 },
	{
		category: TITLE_SLOT_DEF.category,
		group: TITLE_SLOT_DEF.group,
		label: TITLE_SLOT_DEF.label,
		slot: TITLE_SLOT_DEF.slot,
	},
	// The title above the owner's Engineer buildings (#1346).
	{
		category: BUILDING_TITLE_ITEM_TYPE,
		group: "Cosmetics",
		label: "Building Title",
		slot: BUILDING_TITLE_SLOT_ID,
	},
	{ category: "Chat Dye", group: "Name", label: "Chat Paint", slot: 5 },
	...multi(
		"Passive Name Tags",
		"Passive Name Tag",
		"Name Tag",
		[44, 45, 46, 47, 48, 49, 50, 51]
	),
	...multi(
		"Battle Cries",
		"Battle Cry",
		"Battle Call",
		[6, 11, 12, 13, 14, 34, 35, 36]
	),
	...multi("REMs", "REM", "REM", [24, 37, 38, 39, 40, 41, 42, 43]),
	...multi("Emotes", "Emote", "Emote", [2, 18, 19, 20, 21, 31, 32, 33]),
	...multi("Sprays", "Spray", "Emote", [52, 53, 54, 55, 56, 57, 58, 59]),
	// Text item types (@hype/contracts/item-effects), one slot each.
	...ITEM_EFFECT_SLOTS.map((s) => ({
		category: s.spec.type,
		group: s.spec.group,
		label: s.label,
		slot: s.slot,
	})),
];

/** The slots the website shows: without those of pets until pets are out (#1608). */
export const SHOWN_LOADOUT_SLOTS: LoadoutSlotDef[] = LOADOUT_SLOTS.filter(
	({ category, slot }) =>
		PETS_PUBLIC || (slot !== PET_SLOT_ID && category !== MINI_HAT_ITEM_TYPE)
);

/** Whether a slot may be set to "Random Item": not the title, the medal, the pet or a hat. */
export const canRandomizeSlot = (slot: number): boolean =>
	slot !== TITLE_SLOT_ID &&
	slot !== WORN_MEDAL_SLOT_ID &&
	slot !== PET_SLOT_ID &&
	!isMiniHatSlot(slot);

export const LOADOUT_SLOT_BY_ID = new Map(
	LOADOUT_SLOTS.map((s) => [s.slot, s])
);

/** Item types that can be equipped (load_inventory_item.php "Equip" button). */
const EQUIPPABLE_TYPES = new Set([
	"Consumable",
	"Trail",
	"Name Dye",
	"Chat Dye",
	"Emote",
	"Battle Call",
	"Medic Cry",
	"Taunt Reaction",
	"Ubercharge Reaction",
	"Death Cry",
	"REM",
	"Dispenser Theme",
	"Spawn Music",
	"Upgrade Station Music",
	"Charge Reaction",
	"Badge",
	TITLE_ITEM_TYPE,
	BUILDING_TITLE_ITEM_TYPE,
	DEATH_RAGDOLL_ITEM_TYPE,
	AFK_SPRITE_ITEM_TYPE,
	PET_ITEM_TYPE,
	MEDAL_ITEM_TYPE,
	BACKBLING_ITEM_TYPE,
	MINI_HAT_ITEM_TYPE,
	ENTRANCE_THEME_ITEM_TYPE,
	SPRAY_SOUND_ITEM_TYPE,
	MENTION_SOUND_ITEM_TYPE,
	ROUND_START_MUSIC_ITEM_TYPE,
	ROUND_MUSIC_ITEM_TYPE,
]);

/** Slot categories only their exact item type fits. */
const EXACT_CATEGORIES: readonly string[] = [TITLE_ITEM_TYPE, PET_ITEM_TYPE];

/**
 * Whether an item of `type` fits a slot of `category` (legacy `item_type LIKE
 * %category%`). The title slot takes "Player Title" only, never a "Hud Title",
 * and the pet slot "Pet" only, never "Pet Food".
 */
export const fitsSlot = (type: string, category: string): boolean =>
	EXACT_CATEGORIES.includes(category)
		? type === category
		: type.includes(category);

export const isEquippableType = (type: string): boolean =>
	EQUIPPABLE_TYPES.has(type) ||
	type.includes("Name Tag") ||
	itemEffectOf(type) !== null;

/** Slots an item of `type` may be equipped into. */
export const slotsForType = (type: string): LoadoutSlotDef[] =>
	isEquippableType(type)
		? LOADOUT_SLOTS.filter((s) => fitsSlot(type, s.category))
		: [];

/**
 * Whether this item may be put in the slot `def`: by its type, and every medal
 * in the Badge slot (#769). `equipItem` checks the rest of each slot's rules.
 */
export const itemFitsSlot = (
	item: { type?: string | null },
	def: LoadoutSlotDef
): boolean =>
	fitsSlot(item.type ?? "", def.category) ||
	(def.slot === BADGE_SLOT_ID && item.type === MEDAL_ITEM_TYPE);

/**
 * Slots this item may be equipped into, the usual one first. Every medal fits
 * the Badge slot (#769); only a level medal is worn on the character too
 * (#204), the others have no model.
 */
export const slotsForItem = (item: {
	function?: string | null;
	type?: string | null;
}): LoadoutSlotDef[] => {
	if (item.type !== MEDAL_ITEM_TYPE) {
		return slotsForType(item.type ?? "");
	}
	const ids = isWornMedal(item.function)
		? [WORN_MEDAL_SLOT_ID, BADGE_SLOT_ID]
		: [BADGE_SLOT_ID];
	return ids.flatMap((id) => LOADOUT_SLOT_BY_ID.get(id) ?? []);
};

/** Item types with an in-game `/preview <id>` (load_inventory_item.php). */
const PREVIEW_TYPES = new Set([
	"Name Dye",
	"Chat Dye",
	"Battle Call",
	"Medic Cry",
	"Ubercharge Reaction",
	"Death Cry",
	"REM",
	"Dispenser Theme",
	"Charge Reaction",
	MENTION_SOUND_ITEM_TYPE,
]);
export const isPreviewableType = (type: string): boolean =>
	PREVIEW_TYPES.has(type) || type.includes("Name Tag");
