// What the site says about a shop voucher (#202): the cart and the staff list.
import type { VoucherKind } from "@hype/contracts/voucher-discount";
import type { VoucherProblem } from "@hype/contracts/vouchers";

import { formatCreditsFull } from "@/lib/format";

/** Names said in full before "and 2 more". */
const NAMED = 3;

/** "10% off" or "$5.00 off". */
export const discountText = ({
	kind,
	value,
}: {
	kind: VoucherKind;
	value: number;
}): string =>
	kind === "percent" ? `${value}% off` : `${formatCreditsFull(value)} off`;

/** What the voucher counts for. */
export function coversText(items: readonly { name: string }[]): string {
	if (items.length === 0) {
		return "Every item in the shop";
	}
	const names = items.slice(0, NAMED).map(({ name }) => name);
	const more = items.length - names.length;
	return more > 0
		? `Only ${names.join(", ")} and ${more} more`
		: `Only ${names.join(", ")}`;
}

/** Why the voucher in the cart takes nothing off, and what happens now. */
export const PROBLEM_TEXT: Record<VoucherProblem, string> = {
	ended: "This voucher has ended. You pay the full price.",
	expired: "This voucher has expired. You pay the full price.",
	"no-copy": "You no longer have this voucher. You pay the full price.",
	"no-match":
		"It does not count for the items in your cart. It is not used up if you buy now.",
	used: "You already used this code. You pay the full price.",
	"used-up": "This code is used up. You pay the full price.",
};
