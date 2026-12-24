// Reward tickets, the player's own (mounted at /api/commerce by ../commerce.ts):
//
//   GET  /tickets                    balance, totals, Titan+ price
//   POST /tickets/redeem {cost,days} spend tickets for Titan+ time
//
// Tickets are earned through staff approvals only and are spent only on
// Titan+ (services/reward-tickets). Their history is the shared ledger:
// GET /ledger?currency=tickets (./hub.ts).
import {
	rewardTicketRedeemInputSchema,
	rewardTicketRedeemResponse,
	rewardTicketSummarySchema,
} from "@hype/contracts/reward-tickets";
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
import {
	redeemTicketsForPlus,
	ticketSummary,
} from "../../services/reward-tickets/wallet";

export const ticketRoutes = new Hono<AppEnv>()
	.get(
		"/tickets",
		describe({
			response: rewardTicketSummarySchema,
			summary: "Your reward ticket balance and the Titan+ price",
		}),
		requireUser,
		async (c) => c.json(await ticketSummary(currentUser(c).id))
	)
	.post(
		"/tickets/redeem",
		describe({
			errors: [
				{ code: "INSUFFICIENT_TICKETS", status: 409 },
				{ code: "PRICE_CHANGED", status: 409 },
			],
			response: rewardTicketRedeemResponse,
			summary: "Redeem reward tickets for Titan+ time",
		}),
		requireUser,
		rateLimit({ key: "commerce.tickets.redeem", max: 10, windowMs: 60_000 }),
		idempotent(),
		validate("json", rewardTicketRedeemInputSchema),
		async (c) =>
			c.json(await redeemTicketsForPlus(currentUser(c).id, c.req.valid("json")))
	);
