// The first Titan+ only and limited shop items (#1811), the Buffering emote
// (#297) and the Reversed death cry (#296). services/commerce/sale-rules.ts holds the rules when they are bought.
// The ensure job writes the items to the catalog; existing rows (and staff
// edits, also of the limit) stay.
import {
	TITLE_ITEM_IMAGE,
	TITLE_ITEM_TYPE,
	TITLE_NAME_PREFIX,
} from "@hype/contracts/player-titles";
import { titleItemDescription } from "@hype/contracts/title-item-info";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 4940 on, clear of the Chat Bubbles (4900 on). Never reuse one. */
export const SHOP_EXCLUSIVE_FIRST_ID = 4940;

const title = (
	words: string,
	colour: string
): Pick<
	CatalogItemDef,
	"description" | "function" | "image" | "name" | "type"
> => ({
	description: titleItemDescription(null, { forSale: true }),
	function: colour,
	image: TITLE_ITEM_IMAGE,
	name: `${TITLE_NAME_PREFIX}${words}`,
	type: TITLE_ITEM_TYPE,
});

/** The descriptions follow the text item stock (text-item-stock.ts). */
const joinMessage = (
	name: string,
	colour: string,
	text: string
): ReturnType<typeof title> => ({
	description: `Everyone reads "${text}" in chat when you join a server, with your name in it. Equip it in your loadout's Join Message slot.`,
	function: `${colour}|${text}`,
	image: TITLE_ITEM_IMAGE,
	name: `Join Message: ${name}`,
	type: "Join Message",
});

const hudTitle = (text: string, colour: string): ReturnType<typeof title> => ({
	description: `Teammates who aim at you read "${text}" on their target HUD. Equip it in your loadout's Hud Title slot.`,
	function: `${colour}|${text}`,
	image: TITLE_ITEM_IMAGE,
	name: `Hud Title: ${text}`,
	type: "Hud Title",
});

export const SHOP_EXCLUSIVES: readonly CatalogItemDef[] = [
	{
		...title("First Class Merc", "FFD700"),
		legacyId: SHOP_EXCLUSIVE_FIRST_ID,
		plusOnly: true,
		price: 9999,
		quality: "Rare",
	},
	{
		...joinMessage(
			"Red Carpet",
			"#FF4040",
			"Roll out the red carpet, {name} is here"
		),
		legacyId: SHOP_EXCLUSIVE_FIRST_ID + 1,
		plusOnly: true,
		price: 9999,
		quality: "Rare",
	},
	{
		...hudTitle("Backstage Pass", "#EF4293"),
		legacyId: SHOP_EXCLUSIVE_FIRST_ID + 2,
		plusOnly: true,
		price: 9999,
		quality: "Rare",
	},
	{
		...title("Limited Edition", "D32CE6"),
		legacyId: SHOP_EXCLUSIVE_FIRST_ID + 3,
		price: 14_999,
		quality: "Epic",
		shopLimit: 50,
	},
	{
		...hudTitle("Collector's Item", "#40E0D0"),
		legacyId: SHOP_EXCLUSIVE_FIRST_ID + 4,
		price: 14_999,
		quality: "Epic",
		shopLimit: 50,
	},
	{
		...joinMessage(
			"Final Boss",
			"#FFD700",
			"The final boss has entered the server: {name}"
		),
		legacyId: SHOP_EXCLUSIVE_FIRST_ID + 5,
		price: 49_999,
		quality: "Legendary",
		shopLimit: 25,
	},
	{
		description:
			"The spinning circle everyone knows. Show it above your head while you think, or while you lag.",
		function: "buffering",
		image: "art/items/emotes/buffering.webp",
		legacyId: SHOP_EXCLUSIVE_FIRST_ID + 6,
		name: "Buffering",
		price: 3999,
		quality: "Rare",
		type: "Emote",
	},
	{
		description: "Your class's death scream, played backwards when you die.",
		function: "reversed",
		image: "images/items/death_sound.png",
		legacyId: SHOP_EXCLUSIVE_FIRST_ID + 7,
		name: "Reversed",
		price: 3999,
		quality: "Uncommon",
		type: "Death Cry",
	},
];

/** Adds the items the catalog is missing. */
export const ensureShopExclusives = (): Promise<number> =>
	ensureReleasedItems(SHOP_EXCLUSIVES);
