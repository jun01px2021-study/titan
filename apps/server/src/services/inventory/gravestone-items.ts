// Gravestone Message shop items (#255): the message on the small gravestone
// titan-hud (gravestones.sp) puts where the owner dies, worn in the Gravestone
// Message loadout slot. The function is the shared text item format
// `#RRGGBB|text` (@hype/contracts/item-effects); the last item is blank, so a
// Titan+ member writes their own. The ensure job writes them to the catalog;
// existing rows (and staff edits) stay.
import { TITLE_ITEM_IMAGE } from "@hype/contracts/player-titles";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 4600 on, clear of the site looks (4300-4559). */
export const GRAVESTONE_FIRST_ID = 4600;

const ITEM_TYPE = "Gravestone Message";

type Quality = CatalogItemDef["quality"];

/** Integer cents by quality. */
const PRICE = {
	Common: 2999,
	Epic: 14_999,
	Legendary: 49_999,
	Rare: 9999,
	Uncommon: 4999,
} as const satisfies Partial<Record<Quality, number>>;

/** [quality, item name, colour, message]. Add new rows at the end: the row number is the legacy id. */
const MESSAGES: readonly [
	quality: keyof typeof PRICE,
	name: string,
	colour: string,
	text: string,
][] = [
	["Common", "Told You So", "#FFFFFF", "Told you so"],
	["Common", "Snack Break", "#FFA600", "Gone to get snacks"],
	["Common", "Be Right Back", "#4BDEFF", "Be right back"],
	["Common", "Looked Safe", "#E0DA66", "It looked safe from over there"],
	["Common", "Medic Was Busy", "#FF8FB1", "The Medic was busy"],
	["Common", "Sticky Situation", "#64E765", "Stepped on a sticky"],
	["Common", "Score Line", "#C8CBC2", "Here lies my K/D"],
	["Common", "Fine, Nice Shot", "#FF7F50", "Fine, that was a nice shot"],
	["Uncommon", "Not Looking", "#40E0D0", "I was not even looking"],
	["Uncommon", "Zero Days", "#FFD700", "Zero days since the last incident"],
	["Uncommon", "Pushy Cart", "#FF7F50", "The cart can push itself from here"],
	["Uncommon", "Bad Connection", "#4BDEFF", "I blame the teleporter"],
	["Uncommon", "Spot Taken", "#3EB489", "This spot is taken"],
	["Uncommon", "Do Not Disturb", "#C8CBC2", "Do not disturb, respawning"],
	["Uncommon", "Too Many Rockets", "#FF4040", "One rocket jump too many"],
	[
		"Rare",
		"Trust Issues",
		"#EF4293",
		"Stabbed in the back by a teammate, or so I thought",
	],
	[
		"Rare",
		"Mid-Reload",
		"#E0DA66",
		"Died as I lived: in the middle of a reload",
	],
	["Rare", "Full Ammo", "#FFA600", "Still had full ammo"],
	[
		"Rare",
		"Friendly Sentry",
		"#4169E1",
		"The sentry was friendly, until it was not",
	],
	["Rare", "Rest in Pieces", "#FF4040", "Rest in pieces"],
	["Rare", "Water My Flowers", "#64E765", "Somebody please water my flowers"],
	["Epic", "Mostly Me", "#8A45EE", "The ground here is 90 percent me"],
	["Epic", "Loved by Few", "#D32CE6", "Loved by few, killed by many"],
	[
		"Epic",
		"Frequent Visitor",
		"#40E0D0",
		"Frequent visitor, please keep my place",
	],
	[
		"Legendary",
		"Respawning With Style",
		"#FFD700",
		"Not dead, just respawning with style",
	],
	[
		"Legendary",
		"Unsung Hero",
		"#FF8FB1",
		"Here rests a hero, says nobody on the scoreboard",
	],
];

/** The blank one: its owner writes the message, which needs Titan+. */
const OWN_WORDS: CatalogItemDef = {
	description:
		"A gravestone message without words yet. Titan+ members write their own on it, up to 64 characters: open it in your inventory. Equip it in your loadout's Gravestone Message slot.",
	function: "#FFFFFF|",
	image: TITLE_ITEM_IMAGE,
	legacyId: GRAVESTONE_FIRST_ID + 99,
	name: `${ITEM_TYPE}: Your Own Words`,
	price: PRICE.Uncommon,
	quality: "Rare",
	type: ITEM_TYPE,
};

export const GRAVESTONE_ITEMS: readonly CatalogItemDef[] = [
	...MESSAGES.map(
		([quality, name, colour, text], row): CatalogItemDef => ({
			description: `Leaves a gravestone where you die in game that reads "${text}". Equip it in your loadout's Gravestone Message slot.`,
			function: `${colour}|${text}`,
			image: TITLE_ITEM_IMAGE,
			legacyId: GRAVESTONE_FIRST_ID + row,
			name: `${ITEM_TYPE}: ${name}`,
			price: PRICE[quality],
			quality,
			type: ITEM_TYPE,
		})
	),
	OWN_WORDS,
];

/** Adds the gravestone messages the catalog is missing. */
export const ensureGravestoneItems = (
	items: readonly CatalogItemDef[] = GRAVESTONE_ITEMS
): Promise<number> => ensureReleasedItems(items);
