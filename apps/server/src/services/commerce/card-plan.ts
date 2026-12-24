// The card prices of Titan+ (/plus) and gems (the Bank), read from the Polar
// product, so a page never shows another price than the checkout. Kept in
// memory: a page view waits for Polar once at most, later ones get the last
// known price while it is read again.
import type { createPolarClient } from "@hype/auth/lib/payments";

import { logEvent } from "../../lib/request-log";
import { polarClient } from "./polar-client";
import { gemsOf } from "./polar-product";

export interface CardPlan {
	/** Before any tax the checkout adds. */
	amountCents: number;
	/** ISO code in capitals. */
	currency: string;
	/** "month", "year", … */
	interval: string;
	intervalCount: number;
}

/** Gems sold by card, once per checkout. */
export interface GemPack {
	/** Before any tax the checkout adds. */
	amountCents: number;
	/** ISO code in capitals. */
	currency: string;
	gems: number;
}

type PolarProduct = Awaited<
	ReturnType<ReturnType<typeof createPolarClient>["products"]["get"]>
>;

/** What the price is read from; the SDK's product satisfies it. */
type PricedProduct = Pick<
	PolarProduct,
	"is_archived" | "prices" | "recurring_interval" | "recurring_interval_count"
>;

const FRESH_MS = 10 * 60_000;
const RETRY_MS = 60_000;
const TIMEOUT_SECONDS = 3;

/** The product's fixed price (US dollars first), or null. */
function fixedPriceOf(product: Pick<PricedProduct, "prices">) {
	const fixed = product.prices.flatMap((entry) =>
		entry.amount_type === "fixed" && !entry.is_archived
			? [
					{
						amountCents: entry.price_amount,
						currency: entry.price_currency.toUpperCase(),
					},
				]
			: []
	);
	return fixed.find((p) => p.currency === "USD") ?? fixed[0] ?? null;
}

/** The product's fixed recurring price, or null. */
export function planOf(product: PricedProduct): CardPlan | null {
	if (product.is_archived || !product.recurring_interval) {
		return null;
	}
	const chosen = fixedPriceOf(product);
	return chosen
		? {
				...chosen,
				interval: product.recurring_interval,
				intervalCount: product.recurring_interval_count ?? 1,
			}
		: null;
}

/** The gems and price of a one-time gem pack, or null when it is not one. */
export function gemPackOf(
	product: Pick<
		PolarProduct,
		"is_archived" | "metadata" | "prices" | "recurring_interval"
	>
): GemPack | null {
	if (product.is_archived || product.recurring_interval) {
		return null;
	}
	const price = fixedPriceOf(product);
	const gems = gemsOf(product.metadata);
	return price && gems ? { ...price, gems } : null;
}

const readProduct = (productId: string) =>
	polarClient().products.get(productId, { timeout: TIMEOUT_SECONDS });

/** A reader with its own memory (one per product below; tests make theirs). */
function createProductReader<T>(
	read: (productId: string) => Promise<T | null>,
	now: () => number = Date.now
) {
	let known: T | null = null;
	let readAgainAt = 0;
	let reading: Promise<void> | null = null;

	const refresh = async (productId: string) => {
		try {
			known = await read(productId);
			readAgainAt = now() + FRESH_MS;
		} catch (error) {
			// The last known price stays; without one the page names no price.
			readAgainAt = now() + RETRY_MS;
			logEvent("warn", { action: "polar.price_unavailable" }, error);
		} finally {
			reading = null;
		}
	};

	return async (productId: string | undefined): Promise<T | null> => {
		if (!productId) {
			return null;
		}
		if (now() >= readAgainAt) {
			reading ??= refresh(productId);
			if (!known) {
				await reading;
			}
		}
		return known;
	};
}

export const createCardPlanReader = createProductReader<CardPlan>;

/** GET /commerce/plus `cardPlan`: null while card payments are off. */
export const cardPlan = createCardPlanReader(async (id) =>
	planOf(await readProduct(id))
);

/** GET /commerce/meta `gemPack`: null while gems are not sold by card. */
export const gemPack = createProductReader<GemPack>(async (id) =>
	gemPackOf(await readProduct(id))
);
