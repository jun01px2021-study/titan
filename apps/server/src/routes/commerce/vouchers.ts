// Shop vouchers (#202).
//
// Players, at /api/commerce:
// GET  /vouchers                                  the vouchers I can use
// PUT  /cart/voucher { code | voucherId | remove }  the one voucher of my cart
//
// Staff, at /api/commerce/admin/vouchers:
// GET  /?q&show&page&limit    admin: every voucher
// POST / { name, code | itemId, … }  root: make one
// PUT  /:id/end { reason }    admin: end one for good
// GET  /birthday              root: the yearly birthday gift (#222)
// PUT  /birthday { enabled, kind, value, validDays, reason }  root: change it
import {
	birthdayVoucherInputSchema,
	birthdayVoucherSettingsSchema,
} from "@hype/contracts/birthday-voucher";
import { cartSchema } from "@hype/contracts/commerce";
import { hubIdSchema } from "@hype/contracts/exchange-hub";
import {
	cartVoucherSetSchema,
	myVouchersSchema,
} from "@hype/contracts/vouchers";
import {
	adminVoucherSchema,
	adminVouchersSchema,
	voucherCreateSchema,
	voucherEndSchema,
	voucherListQuerySchema,
} from "@hype/contracts/vouchers-admin";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireRole,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe, type RouteError } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import {
	getBirthdayVoucher,
	saveBirthdayVoucher,
} from "../../services/commerce/birthday-voucher";
import { getCart } from "../../services/commerce/cart";
import { myVouchers, setCartVoucher } from "../../services/commerce/vouchers";
import {
	createVoucher,
	endVoucher,
	listVouchers,
} from "../../services/commerce/vouchers-admin";

const TAGS = ["commerce"];
const idParam = z.object({ id: hubIdSchema });
const NOT_FOUND = { code: "VOUCHER_NOT_FOUND", status: 404 } as const;
/** A voucher that does not work now. The cart checkout answers these too. */
export const VOUCHER_REFUSED: RouteError[] = [
	{ code: "VOUCHER_ENDED", status: 409 },
	{ code: "VOUCHER_EXPIRED", status: 409 },
	{ code: "VOUCHER_NO_COPY", status: 409 },
	{ code: "VOUCHER_USED", status: 409 },
	{ code: "VOUCHER_USED_UP", status: 409 },
];

export const voucherRoutes = new Hono<AppEnv>()
	.get(
		"/vouchers",
		describe({
			response: myVouchersSchema,
			summary: "The shop vouchers I can use now",
			tags: TAGS,
		}),
		requireUser,
		async (c) => c.json(await myVouchers(currentUser(c).id))
	)
	.put(
		"/cart/voucher",
		describe({
			errors: [NOT_FOUND, ...VOUCHER_REFUSED],
			response: cartSchema,
			summary: "Put one voucher in my cart, or take it out",
			tags: TAGS,
		}),
		requireUser,
		// Also stops guessing codes.
		rateLimit({ key: "commerce.cart-voucher", max: 15, windowMs: 60_000 }),
		validate("json", cartVoucherSetSchema),
		async (c) => {
			const { id } = currentUser(c);
			await setCartVoucher(id, c.req.valid("json"));
			return c.json(await getCart(id));
		}
	);

export const vouchersAdminRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: adminVouchersSchema,
			summary: "Shop vouchers with what each one took off",
			tags: TAGS,
		}),
		requireRole("admin"),
		validate("query", voucherListQuerySchema),
		async (c) => c.json(await listVouchers(c.req.valid("query")))
	)
	.post(
		"/",
		describe({
			errors: [
				{ code: "VOUCHER_ITEM_NOT_SOLD", status: 400 },
				{ code: "ITEM_NOT_FOUND", status: 404 },
				{ code: "VOUCHER_EXISTS", status: 409 },
			],
			response: adminVoucherSchema,
			summary: "Make a shop voucher: a code or an item (root)",
			tags: TAGS,
		}),
		requireRole("root"),
		idempotent(),
		validate("json", voucherCreateSchema),
		async (c) =>
			c.json(await createVoucher(c.req.valid("json"), staffActorOf(c)))
	)
	.get(
		"/birthday",
		describe({
			response: birthdayVoucherSettingsSchema,
			summary: "The yearly birthday gift from titan.tf (root)",
			tags: TAGS,
		}),
		requireRole("root"),
		async (c) => c.json(await getBirthdayVoucher())
	)
	.put(
		"/birthday",
		describe({
			description:
				"What players get on their birthday, or nothing when it is off. Vouchers already given do not change. The reason goes in the staff log.",
			response: birthdayVoucherSettingsSchema,
			summary: "Change the yearly birthday gift from titan.tf (root)",
			tags: TAGS,
		}),
		requireRole("root"),
		idempotent(),
		validate("json", birthdayVoucherInputSchema),
		async (c) =>
			c.json(await saveBirthdayVoucher(c.req.valid("json"), staffActorOf(c)))
	)
	.put(
		"/:id/end",
		describe({
			errors: [NOT_FOUND],
			response: adminVoucherSchema,
			summary: "End a shop voucher for good (logged with the reason)",
			tags: TAGS,
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", voucherEndSchema),
		async (c) =>
			c.json(
				await endVoucher(
					c.req.valid("param").id,
					c.req.valid("json").reason,
					staffActorOf(c)
				)
			)
	);
