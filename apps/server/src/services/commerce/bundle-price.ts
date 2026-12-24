// What a bundle costs a player (#1850): pure arithmetic, no database.
//
// The bundle's price is shared over its copies in proportion to their normal
// prices. A look the player already has is left out together with its share,
// so owning part of a set makes the rest cheaper. No copy ever costs more than
// it does alone today, and what each one cost is what the shop's buy-back goes
// by, so a bundle taken apart never sells back for more than was paid.

export interface BundlePart {
	id: string;
	/** Bought once, then never needed again (a look for the website). */
	once: boolean;
	/** Normal shop price of one copy, cents. */
	price: number;
	quantity: number;
	/** What one copy costs alone today, cents. */
	salePrice: number;
}

export interface BundleLine {
	id: string;
	price: number;
}

export interface BundleQuote {
	/** What the same copies cost one by one today. */
	fullPrice: number;
	/** One line per copy the player gets, with what it costs. */
	lines: BundleLine[];
	/** Ids left out because the player has them. */
	owned: string[];
	price: number;
}

/** `total` split over `weights`, in whole cents that add up to it exactly. */
export function shareOut(total: number, weights: readonly number[]): number[] {
	const sum = weights.reduce((a, b) => a + b, 0);
	if (sum <= 0) {
		return weights.map(() => 0);
	}
	const exact = weights.map((weight) => (total * weight) / sum);
	const shares = exact.map(Math.floor);
	const left = total - shares.reduce((a, b) => a + b, 0);
	// The cents lost to rounding go to the largest remainders, first come first.
	const order = exact
		.map((value, index) => ({ index, rest: value - Math.floor(value) }))
		.sort((a, b) => b.rest - a.rest || a.index - b.index);
	for (const { index } of order.slice(0, left)) {
		shares[index] = (shares[index] ?? 0) + 1;
	}
	return shares;
}

/** The bundle at `bundlePrice` for a player for whom `has` says what they own. */
export function quoteBundle(
	parts: readonly BundlePart[],
	bundlePrice: number,
	has: (id: string) => boolean = () => false
): BundleQuote {
	const copies = parts.flatMap((part) =>
		Array.from({ length: part.quantity }, () => part)
	);
	const shares = shareOut(
		bundlePrice,
		copies.map((copy) => copy.price)
	);
	const isOwned = (part: BundlePart) => part.once && has(part.id);
	const lines = copies.flatMap((copy, index) =>
		isOwned(copy)
			? []
			: [{ id: copy.id, price: Math.min(shares[index] ?? 0, copy.salePrice) }]
	);
	return {
		fullPrice: parts
			.filter((part) => !isOwned(part))
			.reduce((sum, part) => sum + part.salePrice * part.quantity, 0),
		lines,
		owned: parts.filter(isOwned).map((part) => part.id),
		price: lines.reduce((sum, line) => sum + line.price, 0),
	};
}
