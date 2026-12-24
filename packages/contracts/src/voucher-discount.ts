// What a shop voucher takes off (#202). Zod-free and import-free: the server
// charges with it, and the cart page and the staff form show the same numbers.
// Money is integer cents.

export const VOUCHER_KINDS = ["percent", "fixed"] as const;
export type VoucherKind = (typeof VOUCHER_KINDS)[number];

export const VOUCHER_LIMITS = {
	/** Most cents a fixed voucher takes off ($1,000). */
	fixedCents: 100_000,
	/** Most items one voucher can be limited to. */
	items: 50,
	/** Longest name of a voucher. */
	name: 60,
	percent: 100,
	/** Most purchases a code can be used for; 0 is no limit. */
	uses: 1_000_000,
	/** The longest a voucher can run, in seconds (10 years). */
	validSeconds: 315_360_000,
} as const;

export const VOUCHER_CODE_MAX_LENGTH = 24;
/** 3 to 24 letters, digits, dashes and underscores. */
export const VOUCHER_CODE_RE = /^[A-Za-z0-9_-]{3,24}$/;

export interface VoucherRule {
	/** The items it counts for; empty is every item of the shop. */
	itemIds: readonly string[];
	kind: VoucherKind;
	/** Percent (1 to 100), or cents. */
	value: number;
}

/** Whether the voucher counts for an item. */
export const voucherCovers = (
	{ itemIds }: Pick<VoucherRule, "itemIds">,
	itemId: string
): boolean => itemIds.length === 0 || itemIds.includes(itemId);

/**
 * Cents the voucher takes off these lines: a part of what the items it counts
 * for cost, or a fixed amount. Never more than those items cost.
 */
export function voucherDiscount(
	rule: VoucherRule,
	lines: readonly { itemId: string; price: number; quantity: number }[]
): number {
	const covered = lines.reduce(
		(sum, { itemId, price, quantity }) =>
			voucherCovers(rule, itemId) ? sum + price * quantity : sum,
		0
	);
	const off =
		rule.kind === "percent"
			? Math.round((covered * rule.value) / 100)
			: rule.value;
	return Math.max(0, Math.min(covered, off));
}

/**
 * The prices of single copies with `discount` taken off the ones the voucher
 * counts for, each by its part of the cost. The parts add up to `discount`
 * exactly and no price goes below 0, so what was paid for each copy is known.
 */
export function discountedPrices(
	rule: VoucherRule,
	copies: readonly { itemId: string; price: number }[],
	discount: number
): number[] {
	let cost = copies.reduce(
		(sum, { itemId, price }) =>
			voucherCovers(rule, itemId) ? sum + price : sum,
		0
	);
	let left = Math.min(discount, cost);
	return copies.map(({ itemId, price }) => {
		if (!voucherCovers(rule, itemId) || price <= 0) {
			return price;
		}
		const rest = cost - price;
		const part = Math.floor((left * price) / cost);
		// The copies after this one can take at most what they cost.
		const off = Math.max(left - rest, Math.min(price, part));
		cost = rest;
		left -= off;
		return price - off;
	});
}
