// Coloured gems, the player's own (#184, mounted at /api/commerce by
// ../commerce.ts):
//
//   GET  /coloured-gems                        balances, today's earnings, looks owned
//   POST /coloured-gems/change {amount,from,to} 3 of one colour for 1 of another
//   POST /coloured-gems/spend  {itemId,price}   buy a look of a colour's list
//
// They are earned by playing only (services/coloured-gems/earn.ts), and no
// route sells, gifts or turns them into another currency. Their history is the
// shared ledger: GET /ledger?currency=redgems (./hub.ts).
import {
	colouredGemChangeInputSchema,
	colouredGemChangeResponse,
	colouredGemSpendInputSchema,
	colouredGemSpendResponse,
	colouredGemSummarySchema,
} from "@hype/contracts/coloured-gems";
import { type Context, Hono } from "hono";

import {
	type AppEnv,
	currentProfile,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { spendColouredGems } from "../../services/coloured-gems/spend";
import {
	changeColour,
	colouredGemSummary,
} from "../../services/coloured-gems/wallet";
import { requestKey } from "./common";

const holderOf = (c: Context<AppEnv>) => ({
	id: currentUser(c).id,
	steamId: currentProfile(c).steamId,
});

export const colouredGemRoutes = new Hono<AppEnv>()
	.get(
		"/coloured-gems",
		describe({
			response: colouredGemSummarySchema,
			summary: "Your coloured gems, today's earnings and the looks you own",
		}),
		requireUser,
		async (c) => c.json(await colouredGemSummary(holderOf(c)))
	)
	.post(
		"/coloured-gems/change",
		describe({
			errors: [{ code: "INSUFFICIENT_COLOURED_GEMS", status: 409 }],
			response: colouredGemChangeResponse,
			summary: "Change 3 gems of one colour into 1 of another",
		}),
		requireUser,
		rateLimit({ key: "commerce.colouredgems", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("json", colouredGemChangeInputSchema),
		async (c) => c.json(await changeColour(holderOf(c), c.req.valid("json")))
	)
	.post(
		"/coloured-gems/spend",
		describe({
			errors: [
				{ code: "FLAIR_NOT_FOUND", status: 404 },
				{ code: "FLAIR_ALREADY_OWNED", status: 409 },
				{ code: "INSUFFICIENT_COLOURED_GEMS", status: 409 },
				{ code: "PRICE_CHANGED", status: 409 },
			],
			response: colouredGemSpendResponse,
			summary: "Buy a look with gems of its colour",
		}),
		requireUser,
		rateLimit({ key: "commerce.colouredgems", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("json", colouredGemSpendInputSchema),
		async (c) =>
			c.json(
				await spendColouredGems(holderOf(c), c.req.valid("json"), requestKey(c))
			)
	);
