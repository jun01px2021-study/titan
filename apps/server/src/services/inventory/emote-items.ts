// Emote items (#1837): stickers with their own art, shown over the owner's head
// with !emote (titan-effects/emote.sp). The `function` names the material
// materials/Titan2/Content/Items/emote/<function>.vmt and the picture on the
// site, which is the same art (EMOTE_PICTURE_PREFIX). The ensure job writes
// them to the catalog; existing rows (and staff edits) stay.
import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 14100 on, clear of the site looks (10000 and 12000 on). */
export const EMOTE_FIRST_ID = 14_100;

/** [quality, function, name, price in cents, description]. Add new rows at the end: the row number is the legacy id. */
const DESIGNS: readonly [
	quality: CatalogItemDef["quality"],
	sprite: string,
	name: string,
	price: number,
	description: string,
][] = [
	[
		"Uncommon",
		"MedicPlease",
		"Medic, Please",
		200,
		"The polite version, at full volume.",
	],
	[
		"Uncommon",
		"SentryAhead",
		"Mind the Sentry",
		200,
		"The bullet holes are part of the warning.",
	],
	["Uncommon", "ThanksDoc", "Thanks, Doc", 200, "One clean glove, for once."],
	[
		"Uncommon",
		"GgHats",
		"GG, Nice Hats",
		200,
		"Both teams played. Both teams dressed up.",
	],
	[
		"Uncommon",
		"SrySapper",
		"Sry About That",
		200,
		"He left a note, so it is fine.",
	],
	[
		"Rare",
		"BigLaugh",
		"Big Laugh",
		400,
		"You can hear it through two walls and a spawn door.",
	],
	[
		"Rare",
		"ManlyTears",
		"Manly Tears",
		400,
		"It is raining. Only under the helmet.",
	],
	["Rare", "NiceShot", "Nice Shot", 400, "Good aim. Shame about the hat."],
	[
		"Rare",
		"SpookedDove",
		"Spooked Dove",
		400,
		"He has seen the inside of a Heavy. This is worse.",
	],
	[
		"Rare",
		"StillWaiting",
		"Still Waiting",
		400,
		"The teleporter was going up in just a second.",
	],
	["Epic", "PyroLove", "Warm Feelings", 600, "Mumbled, but clearly meant."],
	[
		"Epic",
		"TotallyScout",
		"Totally Our Scout",
		600,
		"He walks slowly and asks where the Medic is.",
	],
	[
		"Epic",
		"BusterRun",
		"Time to Run",
		600,
		"It only wants to be near the sentry. Do not let it.",
	],
	[
		"Legendary",
		"PanMoney",
		"Pan Money",
		900,
		"Too valuable to hit anyone with. Eggs are fine.",
	],
	[
		"Legendary",
		"Overheated",
		"Overheated",
		900,
		"Someone told him it was only a bot match.",
	],
	[
		"Mythic",
		"ISeeYou",
		"I See You",
		1200,
		"Somewhere, a Demoman is missing this.",
	],
];

export const EMOTE_ITEMS: readonly CatalogItemDef[] = DESIGNS.map(
	([quality, sprite, name, price, description], row): CatalogItemDef => ({
		description: `${description} Shows over your head when you use it with !emote.`,
		function: sprite,
		image: `art/items/emote-${sprite.toLowerCase()}.webp`,
		legacyId: EMOTE_FIRST_ID + row,
		name,
		price,
		quality,
		type: "Emote",
	})
);

/** Adds the emotes the catalog is missing. */
export const ensureEmoteItems = (
	items: readonly CatalogItemDef[] = EMOTE_ITEMS
): Promise<number> => ensureReleasedItems(items);
