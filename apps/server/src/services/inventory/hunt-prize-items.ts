// The grand prizes of The Hunt (#2027): Iconic items, one copy of each, won and
// never sold (price 0). Staff put them in the queue on /admin/hunts. The ensure
// job writes them to the catalog; existing rows (and staff edits) stay.
import {
	TITLE_ITEM_IMAGE,
	TITLE_ITEM_TYPE,
	TITLE_NAME_PREFIX,
} from "@hype/contracts/player-titles";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 14700 on, clear of the Mini Hats (14600 on). Never reuse one. */
export const HUNT_PRIZE_FIRST_ID = 14_700;

/** Add new ones at the end: the place in the list is the legacy id. */
const PRIZES: readonly Omit<
	CatalogItemDef,
	"legacyId" | "price" | "quality"
>[] = [
	{
		description:
			"The first cup ever won in The Hunt, and the dove inside has already moved in. It blinks, it nods, and it is not giving the cup back. Shows over your head when you use it with !emote.",
		function: "DoveCup",
		image: "art/items/emote-dovecup.webp",
		name: "The Dove Cup",
		type: "Emote",
	},
	{
		description:
			"Solid gold payload rails, laid behind you wherever you run. The cart is not included.",
		function: "materials/Titan2/Content/Items/trail/goldrails.vmt",
		image: "art/items/trails/goldrails.webp",
		name: "Trail: The Last Mile",
		type: "Trail",
	},
	{
		description:
			"A gold star on a red scope lens, on a ribbon in RED and BLU, because both teams were looking for it. Equip it to your badge slot to show it off.",
		function: "",
		image: "art/items/badge-first-star.webp",
		name: "The First Star",
		type: "Badge",
	},
	{
		description:
			"The Horseless Headless Horsemann lost his head. Somebody put a crown on it, and now it will not stop smiling. Shows over your head when you use it with !emote.",
		function: "PumpkinKing",
		image: "art/items/emote-pumpkinking.webp",
		name: "The Pumpkin King",
		type: "Emote",
	},
	{
		description:
			'Your gravestone says "Treasure buried here. Unfortunately, so am I" in gold. Players will dig anyway.',
		function: "#FFD700|Treasure buried here. Unfortunately, so am I",
		image: TITLE_ITEM_IMAGE,
		name: "Gravestone Message: Buried Treasure",
		type: "Gravestone Message",
	},
	{
		description:
			"There is one of these, and one of you. Gold, orange and red run through the letters.",
		function: "sweep 6 FFD447 FF7A1A E5322D FFF1B0",
		image: TITLE_ITEM_IMAGE,
		name: `${TITLE_NAME_PREFIX}The One and Only`,
		type: TITLE_ITEM_TYPE,
	},
];

export const HUNT_PRIZE_ITEMS: readonly CatalogItemDef[] = PRIZES.map(
	(prize, row) => ({
		...prize,
		legacyId: HUNT_PRIZE_FIRST_ID + row,
		price: 0,
		quality: "Iconic",
	})
);

/** Adds the prizes the catalog is missing. */
export const ensureHuntPrizeItems = (): Promise<number> =>
	ensureReleasedItems(HUNT_PRIZE_ITEMS);
