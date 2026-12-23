// Which assets of the bot pay a withdrawal, or why it cannot be paid.
import type { PayoutOrder } from "./payout-backend";
import { freeRefined, type SentOffer } from "./steam-payouts";
import type { OfferItem } from "./validator";

/** The most items one withdrawal can hold (same as the backend). */
const MAX_ITEMS = 50;

/** What a withdrawal gives, for log lines. */
export const contents = ({ items, refined }: PayoutOrder) =>
	items?.length ? { items: items.length } : { refined };

type Chosen =
	| { assetIds: string[]; ok: true }
	| { ok: false; reason: "ITEMS_GONE" | "NO_METAL" | "NOT_PREPARED" };

/**
 * The assets that pay a withdrawal, or why it cannot be paid. Items are the very
 * ones the player chose, all of them or none; metal is any that is free.
 */
export function choose(
	{ items, refined }: PayoutOrder,
	free: OfferItem[],
	reservedAssetIds: string[]
): Chosen {
	if (!items?.length) {
		if (refined < 1) {
			return { ok: false, reason: "NOT_PREPARED" };
		}
		const assetIds = freeRefined(free, reservedAssetIds).slice(0, refined);
		return assetIds.length < refined
			? { ok: false, reason: "NO_METAL" }
			: { assetIds, ok: true };
	}
	const assetIds = items.map((i) => i.assetId);
	if (
		refined !== 0 ||
		items.length > MAX_ITEMS ||
		new Set(assetIds).size !== items.length
	) {
		return { ok: false, reason: "NOT_PREPARED" }; // never guess what was meant
	}
	const names = new Map(free.map((i) => [i.assetid, i.market_hash_name]));
	return items.every((i) => i.name && names.get(i.assetId) === i.name)
		? { assetIds, ok: true }
		: { ok: false, reason: "ITEMS_GONE" };
}

/** The assets of an offer that was found to pay this withdrawal. */
export const givenAssets = ({ items }: PayoutOrder, offer: SentOffer) =>
	items?.length
		? items.map((i) => i.assetId)
		: offer.itemsToGive.map((i) => i.assetid);
