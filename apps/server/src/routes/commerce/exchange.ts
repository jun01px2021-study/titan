// Gems exchange: dashboard, history, sell / withdraw (idempotent on the
// Idempotency-Key header) and TF2 items paid by card (server-created Polar
// checkout).
import {
	checkoutResponseSchema,
	exchangeSellRequestSchema,
	exchangeWithdrawRequestSchema,
	tf2OrderRequestSchema,
} from "@hype/contracts/commerce";
import {
	hubIdSchema,
	withdrawalCancelResultSchema,
} from "@hype/contracts/exchange-hub";
import { withdrawalRequirementsResponse } from "@hype/contracts/withdrawal-requirements";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	cacheFor,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { listSearchQ } from "../../lib/list-search-query";
import { describe } from "../../lib/route-meta";
import { startExchangeCheckout } from "../../services/commerce/checkout";
import {
	exchangeOverview,
	getStock,
	orderHistory,
	sellGems,
	withdrawGems,
} from "../../services/commerce/exchange";
import { cancelWithdrawal } from "../../services/commerce/exchange-cancel";
import { createTf2Order } from "../../services/commerce/exchange-tf2";
import { withdrawalRequirements } from "../../services/commerce/withdrawal-rules";
import { purchaseLimit, requestKey } from "./common";
import { createPolarCheckout, polarProductIds } from "./integrations";

/** Reading the requirements may ask Steam about the player. */
const requirementsLimit = rateLimit({
	key: "commerce.requirements.read",
	max: 30,
	store: "memory",
	windowMs: 60_000,
});

export const exchangeRoutes = new Hono<AppEnv>()
	/** GET /exchange → dashboard (wallets, stats, recent 4, stock, queue). */
	.get("/exchange", requireUser, async (c) =>
		c.json(await exchangeOverview(currentUser(c).id))
	)
	/** GET /exchange/stock (public: key/refined price + quantity). */
	.get("/exchange/stock", async (c) => {
		cacheFor(c, 15);
		return c.json(await getStock());
	})
	/**
	 * GET /exchange/orders?view=history|pending|all&q&page&limit. `q` keeps
	 * the orders of the view whose type, status or number holds every word.
	 */
	.get(
		"/exchange/orders",
		requireUser,
		validate(
			"query",
			z.object({
				limit: z.coerce.number().int().min(1).max(100).default(50),
				page: z.coerce.number().int().min(1).max(10_000).default(1),
				q: listSearchQ,
				view: z.enum(["history", "pending", "all"]).default("all"),
			})
		),
		async (c) => {
			const q = c.req.valid("query");
			return c.json(
				await orderHistory(currentUser(c).id, q.view, q.page, q.limit, q.q)
			);
		}
	)
	/** GET /exchange/requirements: what I still need before I may withdraw (#1695). */
	.get(
		"/exchange/requirements",
		describe({
			response: withdrawalRequirementsResponse,
			summary: "What the player needs to withdraw metal, and what is missing",
			tags: ["commerce"],
		}),
		requireUser,
		requirementsLimit,
		async (c) => c.json(await withdrawalRequirements(currentUser(c).id))
	)
	/** POST /exchange/sell { gems } (sell.php / gems.php convert). */
	.post(
		"/exchange/sell",
		requireUser,
		purchaseLimit,
		idempotent(),
		validate("json", exchangeSellRequestSchema),
		async (c) =>
			c.json(
				await sellGems(
					currentUser(c).id,
					c.req.valid("json").gems,
					requestKey(c)
				)
			)
	)
	/** POST /exchange/withdraw { refined } (withdraw.php / gems.php buy_items). */
	.post(
		"/exchange/withdraw",
		requireUser,
		purchaseLimit,
		idempotent(),
		validate("json", exchangeWithdrawRequestSchema),
		async (c) =>
			c.json(
				await withdrawGems(
					currentUser(c).id,
					c.req.valid("json").refined,
					requestKey(c)
				)
			)
	)
	/**
	 * POST /exchange/orders/:id/cancel (#209): take back a gem withdrawal that
	 * no staff member or trade bot has started on; the gems come back once.
	 */
	.post(
		"/exchange/orders/:id/cancel",
		describe({
			errors: [
				{ code: "ORDER_NOT_FOUND", status: 404 },
				{ code: "ORDER_NOT_CANCELLABLE", status: 409 },
			],
			response: withdrawalCancelResultSchema,
			summary: "Cancel a gem withdrawal still waiting in the staff queue",
			tags: ["commerce"],
		}),
		requireUser,
		purchaseLimit,
		validate("param", z.object({ id: hubIdSchema })),
		async (c) =>
			c.json(await cancelWithdrawal(currentUser(c).id, c.req.valid("param").id))
	)
	/** POST /exchange/tf2 { type: key|refined, quantity } → Polar checkout url (keys.php / ref.php). */
	.post(
		"/exchange/tf2",
		describe({
			response: checkoutResponseSchema.extend({ order: z.unknown() }),
			summary: "Order TF2 keys / refined and get a card checkout URL",
			tags: ["commerce"],
		}),
		requireUser,
		purchaseLimit,
		idempotent(),
		validate("json", tf2OrderRequestSchema),
		async (c) => {
			const user = currentUser(c);
			const b = c.req.valid("json");
			const order = await createTf2Order(user.id, b.type, b.quantity);
			const { url } = await startExchangeCheckout(
				order,
				user.id,
				polarProductIds,
				createPolarCheckout
			);
			return c.json({ order, url });
		}
	);
