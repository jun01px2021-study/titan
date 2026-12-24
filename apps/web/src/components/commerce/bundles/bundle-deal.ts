// What a bundle's page and tiles say about its price (#1850). The server works
// out every price; this only adds up the shop prices beside it.
import type { MyShopBundle, ShopBundle } from "@hype/contracts/shop-bundles";

export interface BundleDeal {
	/** What the items still to get cost one by one. */
	full: number;
	/** Ids of the items the player has already. */
	owned: ReadonlySet<string>;
	/** What the player pays for the rest. */
	price: number;
	/** Discount fraction 0..1, as a shop item has it. */
	sale: number;
	saving: number;
}

/** The bundle for a player (`mine`), or for one who has none of it. */
export function bundleDeal(
	bundle: Pick<ShopBundle, "items" | "price">,
	mine?: MyShopBundle
): BundleDeal {
	const owned = new Set(mine?.owned);
	const price = mine?.price ?? bundle.price;
	const full = bundle.items
		.filter(({ id }) => !owned.has(id))
		.reduce((sum, item) => sum + item.salePrice * item.quantity, 0);
	const saving = Math.max(0, full - price);
	return { full, owned, price, sale: full > 0 ? saving / full : 0, saving };
}

/** Every item is owned: nothing is left to buy. */
export const hasWholeBundle = (
	bundle: Pick<ShopBundle, "items">,
	{ owned }: BundleDeal
): boolean => bundle.items.every(({ id }) => owned.has(id));

/** The deal as a shop item's price, for the shared price tag. */
export const dealPrice = ({ full, price, sale }: BundleDeal) => ({
	price: full,
	sale,
	salePrice: price,
});
