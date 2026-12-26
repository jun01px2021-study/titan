// The cart page saves every changed line in one request (#2123).
//
// PUT /api/commerce/cart/items { changes: [{ itemId, quantity }] }
import {
	cartChangesResultSchema,
	cartChangesSchema,
} from "@hype/contracts/commerce";
import { Hono } from "hono";

import {
	type AppEnv,
	currentUser,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { getCart } from "../../services/commerce/cart";
import { setCartQuantities } from "../../services/commerce/cart-changes";
import { cartLimit } from "./common";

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
	async (c) => {
		const { id } = currentUser(c);
		const refused = await setCartQuantities(id, c.req.valid("json").changes);
		return c.json({ cart: await getCart(id), refused });
	}
);
