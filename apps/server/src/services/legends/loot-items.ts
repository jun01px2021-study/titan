// Legend loot (#863): turn a rolled drop into a catalogue item and a drop
// into what chat and the site show (plain name, rarity colour). Items come
// from the same pools as the other random drops: droppable, not retired, no
// gifts, EXP packs, cheat codes or fragments. The pick uses the roll's seeded
// generator, so a stored seed names the same item again.

import {
	type ItemQuality,
	normalizeQuality,
	QUALITY_RGB,
	qualityHex,
} from "@hype/contracts/items";
import type {
	LegendLootDrop,
	LegendLootKind,
} from "@hype/contracts/legends-loot";
import { cleanItemName, type mongoose, StoreItemModel } from "@hype/db";

import { series3CardId, series5LegendCardId } from "../inventory/card-series";
import { DROP_EXCLUDED_FUNCTION_RE } from "../inventory/catalog";
import { droppableFilter } from "../inventory/variants";
import { dollars } from "../market/common";
import {
	type CrateQuality,
	LOOT_CRATES,
	type Rng,
	type RolledDrop,
} from "./loot-roll";

type Id = mongoose.Types.ObjectId;

/** Item types that are never a "titan item" drop (they have their own rows or never drop). */
const NOT_ITEMS = [
	"Art Piece",
	"Artwork",
	"Battle Pass",
	"Blueprint",
	"Chemistry Set",
	"Chest",
	"Display",
	"Event Coin",
	"Hunt Card",
	"Trading Card",
];

/** A drop as stored on the loot row. */
export interface LootDrop {
	amount: number | null;
	/** The granted copy (a string when the reward kernel granted it). */
	inventoryId: Id | string | null;
	itemId: Id | null;
	kind: LegendLootKind;
	name: string;
	quality: string | null;
}

/** Credits when an item pool is empty: a little more for a rarer row. */
const FALLBACK_CENTS = 250;

const base = (): Record<string, unknown> => ({
	...droppableFilter(),
	function: { $not: DROP_EXCLUDED_FUNCTION_RE },
	retiredAt: null,
});

function filterOf(drop: RolledDrop): Record<string, unknown> | null {
	if (drop.kind === "card") {
		return { ...base(), type: "Trading Card" };
	}
	if (drop.kind === "crate") {
		const legacyId = LOOT_CRATES[drop.quality as CrateQuality];
		return legacyId ? { legacyId } : null;
	}
	if (drop.kind === "item") {
		return {
			...base(),
			price: { $gt: 0 },
			quality: drop.quality,
			type: { $nin: NOT_ITEMS },
		};
	}
	return null;
}

/** How often a legend's own card drop is its Series 5 SFM edition (#904). */
export const SFM_EDITION_CHANCE = 0.1;

/**
 * A legend's card drop is that legend's own Series 3 card (#903), or with
 * SFM_EDITION_CHANCE its Series 5 SFM edition (#904). `pick` is the drop's one
 * seeded draw in [0, 1), the same draw that picks any other card, so stored
 * seeds still replay. Null for other drops; resolveDrop falls back to the base
 * card while the SFM set is missing, and to any card while both are.
 */
export function ownCardFilter(
	drop: RolledDrop,
	pick = 1
): Record<string, unknown> | null {
	if (drop.kind !== "card" || !drop.slot || drop.slot < 1 || drop.slot > 7) {
		return null;
	}
	return {
		...base(),
		legacyId:
			pick < SFM_EDITION_CHANCE
				? series5LegendCardId(drop.slot)
				: series3CardId(drop.slot),
		type: "Trading Card",
	};
}

/** `filter` if the catalogue has an item for it, else null. */
async function found(
	filter: Record<string, unknown> | null,
	session: mongoose.ClientSession | null
): Promise<Record<string, unknown> | null> {
	return filter && (await StoreItemModel.exists(filter).session(session))
		? filter
		: null;
}

/** Name of a currency drop ("$2.50", "45 gems"). */
export const currencyName = (kind: "credits" | "gems", amount: number) =>
	kind === "credits" ? dollars(amount) : `${amount} gems`;

/**
 * The catalogue item of an item, card or crate drop (one pick by the seeded
 * generator), or the drop as is for currency. An empty pool pays credits.
 */
export async function resolveDrop(
	drop: RolledDrop,
	rng: Rng,
	session: mongoose.ClientSession | null
): Promise<LootDrop> {
	// One draw per drop: it picks the SFM edition or the base card of a
	// legend's own card drop, and the item of any other pool.
	let draw: number | null = null;
	const take = (): number => {
		draw ??= rng();
		return draw;
	};
	const baseCard = ownCardFilter(drop);
	const own = baseCard
		? ((await found(ownCardFilter(drop, take()), session)) ??
			(await found(baseCard, session)))
		: null;
	const filter = own ?? filterOf(drop);
	if (!filter) {
		const kind = drop.kind === "gems" ? "gems" : "credits";
		const amount = drop.amount ?? FALLBACK_CENTS;
		return {
			amount,
			inventoryId: null,
			itemId: null,
			kind,
			name: currencyName(kind, amount),
			quality: null,
		};
	}
	const count = await StoreItemModel.countDocuments(filter).session(session);
	const item =
		count > 0
			? await StoreItemModel.findOne(filter)
					.select({ name: 1, quality: 1 })
					.session(session)
					.sort({ _id: 1 })
					.skip(Math.floor(take() * count))
					.lean<{ _id: Id; name: string; quality?: string }>()
			: null;
	if (!item) {
		const amount = FALLBACK_CENTS * (drop.tier + 1);
		return {
			amount,
			inventoryId: null,
			itemId: null,
			kind: "credits",
			name: currencyName("credits", amount),
			quality: null,
		};
	}
	return {
		amount: null,
		inventoryId: null,
		itemId: item._id,
		kind: drop.kind,
		name: cleanItemName(item.name),
		quality: item.quality ?? "Common",
	};
}

/** Currency colours: credits gold, gems cyan (the wallet's colours). */
const CURRENCY_QUALITY: Record<"credits" | "gems", ItemQuality> = {
	credits: "Legendary",
	gems: "Lost",
};

/**
 * The name of a stored drop. Credits come from the amount: rows from before
 * #1717 say "2.50 credits". A crate says its rarity: every one is a "Chest".
 */
export const dropName = (drop: {
	amount?: number | null;
	kind: string;
	name: string;
	quality?: string | null;
}): string => {
	if (drop.kind === "credits" && drop.amount) {
		return currencyName("credits", drop.amount);
	}
	return drop.kind === "crate" &&
		drop.quality &&
		!drop.name.includes(drop.quality)
		? `${drop.quality} ${drop.name}`
		: drop.name;
};

/** Credits (cents) that rank next to each rarity, best first. */
const CREDITS_WORTH = [
	{ from: 30_000, worth: 5.5 },
	{ from: 10_000, worth: 4.5 },
	{ from: 2500, worth: 2.5 },
] as const;
const QUALITY_WORTH: Partial<Record<ItemQuality, number>> = {
	Common: 0,
	Epic: 4,
	Legendary: 5,
	Mythic: 6,
	Rare: 3,
	Uncommon: 2,
};

const worthOf = (drop: LootDrop): number => {
	if (drop.kind === "gems") {
		return 1;
	}
	if (drop.kind === "credits") {
		const cents = drop.amount ?? 0;
		return CREDITS_WORTH.find((c) => cents >= c.from)?.worth ?? 1;
	}
	const quality = normalizeQuality(drop.quality);
	return (quality && QUALITY_WORTH[quality]) ?? 0;
};

/** Drops with the best reward first; equals keep their order. */
export const bestFirst = (drops: readonly LootDrop[]): LootDrop[] =>
	[...drops].sort((a, b) => worthOf(b) - worthOf(a));

/** A drop as a notification stores it (core/notification-rewards.ts). */
export const dropReward = (drop: LootDrop) => ({
	amount: drop.amount,
	currency: drop.kind === "credits" || drop.kind === "gems" ? drop.kind : null,
	itemId: drop.itemId ? String(drop.itemId) : null,
	name: dropName(drop),
});

/** What chat and the site show for a stored drop. */
export function dropView(drop: {
	amount?: number | null;
	itemId?: Id | string | null;
	kind: string;
	name: string;
	quality?: string | null;
}): LegendLootDrop {
	const kind = (
		["credits", "gems", "card", "crate", "item"].includes(drop.kind)
			? drop.kind
			: "item"
	) as LegendLootKind;
	const currency = kind === "credits" || kind === "gems";
	const quality: ItemQuality = currency
		? CURRENCY_QUALITY[kind]
		: (normalizeQuality(drop.quality) ?? "Common");
	let amount = drop.amount ?? null;
	if (amount !== null && kind === "credits") {
		// Stored in cents, shown in dollars like every wallet amount.
		amount /= 100;
	}
	return {
		amount,
		color: QUALITY_RGB[quality],
		hex: qualityHex(quality),
		itemId: drop.itemId ? String(drop.itemId) : null,
		kind,
		name: dropName(drop),
		quality: currency ? null : quality,
	};
}
