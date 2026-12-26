// The cart page saves every changed line in one request (#2123).
//
// PUT /api/commerce/cart/items { changes: [{ itemId, quantity }] }
import {
	type CartChanges,
	cartChangesResultSchema,
	cartChangesSchema,
	MAX_CART_ITEMS,
} from "@hype/contracts/commerce";
import { Hono } from "hono";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { getCart } from "../../services/commerce/cart";
import { setCartQuantities } from "../../services/commerce/cart-changes";
import { cartLimit } from "./common";

/**
 * Lines that stay in the cart are saved one after another, so each one counts:
 * a full cart twice a minute. Lines taken out go together and are free.
 */
const lineLimit = rateLimit({
	cost: async (c) => {
		const { changes } = await c.req.json<{ changes: CartChanges }>();
		return changes.filter(({ quantity }) => quantity > 0).length;
	},
	key: "commerce.cart-lines",
	max: 2 * MAX_CART_ITEMS,
	windowMs: 60_000,
});

export const cartChangeRoutes = new Hono<AppEnv>().put(
	"/cart/items",
	describe({
		response: cartChangesResultSchema,
		summary: "Set how many of each of these items my cart holds",
		tags: ["commerce"],
	}),
	requireUser,
	cartLimit,
	idempotent(),
	validate("json", cartChangesSchema),
	lineLimit,
	async (c) => {
		const { id } = currentUser(c);
		const refused = await setCartQuantities(id, c.req.valid("json").changes);
		return c.json({ cart: await getCart(id), refused });
	}
);
