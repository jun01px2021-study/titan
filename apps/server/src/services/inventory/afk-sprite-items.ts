// AFK Sprite items (#1435): the picture over the owner's head while they are
// AFK (@hype/contracts/afk-sprites). titan-effects (afk_sprite.sp) draws it.
// The ensure job writes the items to the catalog and puts two of them in the
// Supply Store; existing rows (and staff edits) stay.
import {
	AFK_SPRITE_ITEM_TYPE,
	AFK_SPRITE_NAME_PREFIX,
	AFK_SPRITES,
	type AfkSprite,
	afkSpriteImage,
} from "@hype/contracts/afk-sprites";
import { CHRISTMAS_2026 } from "@hype/contracts/flair-catalog";
import { StoreItemModel, SupplyOfferModel } from "@hype/db";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 4580 to 4599, between the death ragdolls (4560) and the gravestones (4600). */
export const AFK_SPRITE_FIRST_ID = 4580;

/** [quality, design, price in cents, description]. Add new rows at the end: the row number is the legacy id. */
const DESIGNS: readonly [
	quality: CatalogItemDef["quality"],
	sprite: AfkSprite,
	price: number,
	description: string,
][] = [
	["Uncommon", "Classic_Outline", 200, "The badge from before the moon."],
	[
		"Uncommon",
		"Sandvich",
		200,
		"One bite missing. Back when the rest is gone.",
	],
	["Uncommon", "Coffee", 200, "The coffee is hot. The seat is cold."],
	["Uncommon", "Fishing", 250, "The payload can wait. The fish will not."],
	["Rare", "Doctor", 400, "Please take a number and keep bleeding."],
	["Rare", "Toolbox", 400, "Out cold on a red toolbox. Mind the sentry."],
	["Rare", "Snore", 400, "You can hear this one from the enemy spawn."],
	[
		"Epic",
		"SnowGlobe",
		500,
		"Titan Christmas 2026. Limited: it leaves the shop when the event ends.",
	],
	["Epic", "Cutout", 600, "That player is a cardboard cutout."],
	["Epic", "Sentry", 600, "Nightcap on, barrel down. Do not wake."],
	["Legendary", "Pyroland", 900, "Mmph mmph mmph. Sweet dreams."],
	["Mythic", "Hourglass", 1200, "Time is money. This one is mostly money."],
	[
		"Uncommon",
		"RespawnTimer",
		200,
		"The spider has been here since setup time.",
	],
	[
		"Uncommon",
		"Hungover",
		200,
		"The bottle is resting too. It had a long night.",
	],
	[
		"Rare",
		"DoveNest",
		400,
		"Stand still long enough and somebody moves in upstairs.",
	],
	["Rare", "Unplugged", 400, "Somebody needed the socket for a kettle."],
	[
		"Epic",
		"ClampedCart",
		600,
		"Nobody pushed it for an hour, so now there is a fine to pay.",
	],
	["Epic", "BreadTeleporter", 600, "It was one slice of bread when you left."],
	["Legendary", "CamperVan", 900, "If the hat is on the roof, do not knock."],
	[
		"Mythic",
		"SleepingEye",
		1200,
		"Even a giant haunted eyeball has to blink some time.",
	],
];

/** Sold in the Supply Store only: price 0 keeps an item out of the shop. */
const SUPPLY_ONLY: ReadonlySet<AfkSprite> = new Set([
	"Classic_Outline",
	"SnowGlobe",
]);

export const AFK_SPRITE_ITEMS: readonly CatalogItemDef[] = DESIGNS.map(
	([quality, sprite, price, description], row): CatalogItemDef => ({
		description: `${description} Shows over your head while you are AFK.`,
		function: sprite,
		image: afkSpriteImage(sprite),
		legacyId: AFK_SPRITE_FIRST_ID + row,
		name: `${AFK_SPRITE_NAME_PREFIX}${AFK_SPRITES[sprite]}`,
		price: SUPPLY_ONLY.has(sprite) ? 0 : price,
		quality,
		type: AFK_SPRITE_ITEM_TYPE,
	})
);

interface AfkOffer {
	currency: "credits" | "gems";
	endsAt: Date | null;
	/** Fixed, so every API instance and every run means the same offer. */
	id: string;
	pitch: string;
	price: number;
	sprite: AfkSprite;
}

export const AFK_SPRITE_OFFERS: readonly AfkOffer[] = [
	{
		currency: "gems",
		endsAt: null,
		id: "a1435000000000000000c1a5",
		pitch: "The AFK badge from before the moon, back over your head.",
		// $2.00 at the site's rate, 30 cents a gem.
		price: 7,
		sprite: "Classic_Outline",
	},
	{
		currency: "credits",
		endsAt: new Date(CHRISTMAS_2026.until),
		id: "a1435000000000000000502e",
		pitch: "Snowed in to the chin, lights still on. Gone when Christmas ends.",
		price: 500,
		sprite: "SnowGlobe",
	},
];

/** The pitch of the art before it was redrawn: an offer that still has it gets the new one. */
const OLD_SNOWED_IN_PITCH =
	"A snow globe for the long break. Gone when Christmas ends.";

/** Hours from an order to its delivery. */
const DELIVERY_HOURS = 72;

/**
 * Puts the two Supply Store designs on sale, once: an offer that exists stays
 * as it is, so staff can change or end it; only the pitch of the old Snowed In
 * art is replaced. Returns how many were made.
 */
export async function ensureAfkSpriteOffers(now = new Date()): Promise<number> {
	const open = AFK_SPRITE_OFFERS.filter((o) => !o.endsAt || o.endsAt > now);
	const items = await StoreItemModel.find(
		{
			function: { $in: open.map((o) => o.sprite) },
			legacyId: {
				$gte: AFK_SPRITE_FIRST_ID,
				$lt: AFK_SPRITE_FIRST_ID + DESIGNS.length,
			},
		},
		{ function: 1 }
	).lean();
	const made = await Promise.all(
		open.map(async ({ currency, endsAt, id, pitch, price, sprite }) => {
			const item = items.find((i) => i.function === sprite);
			if (!item) {
				return 0;
			}
			const result = await SupplyOfferModel.updateOne(
				{ _id: id },
				{
					$setOnInsert: {
						currency,
						deliveryHours: DELIVERY_HOURS,
						endsAt,
						exclusive: true,
						items: [{ itemId: item._id, quantity: 1 }],
						pitch,
						price,
						startsAt: now,
						title: `${AFK_SPRITE_NAME_PREFIX}${AFK_SPRITES[sprite]}`,
					},
				},
				{ setDefaultsOnInsert: true, upsert: true }
			);
			await SupplyOfferModel.updateOne(
				{ _id: id, pitch: OLD_SNOWED_IN_PITCH },
				{ $set: { pitch } }
			);
			return result.upsertedCount;
		})
	);
	return made.reduce((sum, count) => sum + count, 0);
}

/** Adds the AFK sprites the catalog is missing, then their two offers. */
export async function ensureAfkSpriteItems(
	items: readonly CatalogItemDef[] = AFK_SPRITE_ITEMS
): Promise<number> {
	const added = await ensureReleasedItems(items);
	await ensureAfkSpriteOffers();
	return added;
}
