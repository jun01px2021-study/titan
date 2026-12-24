// Shop vouchers (#202), staff side: the list, making one (root) and ending one
// (admin). Players: ./vouchers. Money is integer cents.
import { z } from "zod";

import { staffReasonSchema } from "./admin";
import {
	VOUCHER_CODE_RE,
	VOUCHER_KINDS,
	VOUCHER_LIMITS,
} from "./voucher-discount";
import { voucherFacts, voucherItemSchema } from "./vouchers";

const idSchema = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
const wholeNumber = z.number().int();

export const VOUCHER_STATES = ["live", "expired", "used-up", "ended"] as const;
export type VoucherState = (typeof VOUCHER_STATES)[number];

/** One voucher in the staff list. */
export const adminVoucherSchema = z.object({
	...voucherFacts,
	code: z.string().nullable(),
	createdAt: z.string().nullable(),
	/** Cents it took off in all. */
	givenCents: wholeNumber.nonnegative(),
	/** The item that is the voucher, or null when it is a code. */
	item: voucherItemSchema.nullable(),
	state: z.enum(VOUCHER_STATES),
	/** Purchases it was used for. */
	used: z.number().int(),
	/** Purchases a code can be used for; 0 is no limit. */
	uses: z.number().int(),
});
export type AdminVoucher = z.infer<typeof adminVoucherSchema>;

/** GET /api/commerce/admin/vouchers. */
export const adminVouchersSchema = z.object({
	items: z.array(adminVoucherSchema),
	limit: z.number().int(),
	page: z.number().int(),
	pages: z.number().int(),
	total: z.number().int(),
});

export const voucherListQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(25),
	page: z.coerce.number().int().min(1).max(10_000).default(1),
	/** Start of the code, or a part of the name. */
	q: z.string().trim().max(64).default(""),
	/** `live`: players can use it now; `over`: they cannot any more. */
	show: z.enum(["all", "live", "over"]).default("all"),
});
export type VoucherListQuery = z.infer<typeof voucherListQuerySchema>;

/** POST /api/commerce/admin/vouchers (root): a code or an item, never both. */
export const voucherCreateSchema = z
	.object({
		code: z
			.string()
			.trim()
			.regex(VOUCHER_CODE_RE, "Use 3 to 24 letters, digits, - or _")
			.optional(),
		/** The item that is the voucher: each copy works for one purchase. */
		itemId: idSchema.optional(),
		/** The items it counts for; empty is every item of the shop. */
		itemIds: z.array(idSchema).max(VOUCHER_LIMITS.items).default([]),
		kind: z.enum(VOUCHER_KINDS),
		name: z.string().trim().min(1).max(VOUCHER_LIMITS.name),
		/** Codes only: purchases it can be used for in all; 0 is no limit. */
		uses: wholeNumber.min(0).max(VOUCHER_LIMITS.uses).default(0),
		/** How long it runs from now, in seconds. */
		validSeconds: wholeNumber.min(60).max(VOUCHER_LIMITS.validSeconds),
		/** Percent, or cents. */
		value: wholeNumber.min(1).max(VOUCHER_LIMITS.fixedCents),
	})
	.refine((v) => (v.code === undefined) !== (v.itemId === undefined), {
		message: "Give a code or an item, not both",
		path: ["code"],
	})
	.refine((v) => v.kind === "fixed" || v.value <= VOUCHER_LIMITS.percent, {
		message: "A percentage is 1 to 100",
		path: ["value"],
	})
	.refine((v) => v.itemId === undefined || v.uses === 0, {
		message: "An item voucher is limited by its copies",
		path: ["uses"],
	});
export type VoucherCreate = z.infer<typeof voucherCreateSchema>;

/** PUT /api/commerce/admin/vouchers/:id/end (admin): it cannot come back. */
export const voucherEndSchema = staffReasonSchema;
