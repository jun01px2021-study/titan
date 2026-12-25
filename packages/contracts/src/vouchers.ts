// Shop vouchers (#202): a discount on one cart, as a code or as an item in the
// inventory. A percentage or a fixed amount, for every shop item or for some,
// until a date. A cart holds at most one, and it is used up only when the
// purchase succeeds. Money is integer cents. Staff side: ./vouchers-admin.
import { z } from "zod";

import { VOUCHER_KINDS } from "./voucher-discount";

/** Why a voucher in the cart takes nothing off now. */
export const VOUCHER_PROBLEMS = [
	/** Staff ended it. */
	"ended",
	"expired",
	/** The code was used as often as it can be. */
	"used-up",
	/** This player used the code before. */
	"used",
	/** The player has no copy of the voucher item any more. */
	"no-copy",
	/** Nothing in the cart is an item it counts for. */
	"no-match",
] as const;
export type VoucherProblem = (typeof VOUCHER_PROBLEMS)[number];

export const voucherItemSchema = z.object({ id: z.string(), name: z.string() });

/** What every view of a voucher says about it. */
export const voucherFacts = {
	expiresAt: z.string(),
	id: z.string(),
	/** The items it counts for; empty is every item of the shop. */
	items: z.array(voucherItemSchema),
	kind: z.enum(VOUCHER_KINDS),
	name: z.string(),
	/** Percent, or cents. */
	value: z.number().int(),
};

/** The voucher of a cart (`cart.voucher`). */
export const cartVoucherSchema = z.object({
	...voucherFacts,
	/** The code, or null when it is an item. */
	code: z.string().nullable(),
	/** Cents it takes off; the cart's total already has them off. */
	discount: z.number().int().nonnegative(),
	problem: z.enum(VOUCHER_PROBLEMS).nullable(),
});
export type CartVoucher = z.infer<typeof cartVoucherSchema>;

/** PUT /api/commerce/cart/voucher: use a code or a voucher I own, or none. */
export const cartVoucherSetSchema = z.union([
	z.object({ code: z.string().trim().min(1).max(64) }),
	z.object({ voucherId: z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id") }),
	z.object({ remove: z.literal(true) }),
]);
export type CartVoucherSet = z.infer<typeof cartVoucherSetSchema>;

/**
 * GET /api/commerce/vouchers: the voucher items in my inventory, and gifts
 * from titan.tf.
 */
export const myVouchersSchema = z.object({
	items: z.array(
		z.object({
			...voucherFacts,
			/** Copies I own: each one works for one purchase. */
			count: z.number().int(),
			/** A gift from titan.tf that only I can use (the birthday gift, #222). */
			gift: z.boolean(),
		})
	),
});
export type MyVouchers = z.infer<typeof myVouchersSchema>;
