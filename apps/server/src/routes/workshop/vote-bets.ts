// Bets with Lucky Coins on the outcome of a vote (#397), part of ./votes.ts:
//
//   POST   /:id/bets     bet on an option, 18 and over
//   PUT    /:id/bets     staff turn the bets on or off {on}
//
// What a vote's page shows of them comes with GET /:id.
import {
	placeVoteBetResultSchema,
	placeVoteBetSchema,
	voteBetsSwitchSchema,
} from "@hype/contracts/vote-bets";
import { Hono } from "hono";

import { adultGate } from "../../lib/age-gate";
import {
	type AppEnv,
	rateLimit,
	requireRole,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { placeVoteBet, setVoteBets } from "../../services/workshop/vote-bets";
import { actorOf, idParam } from "./schemas";

export const voteBetRoutes = new Hono<AppEnv>()
	.post(
		"/:id/bets",
		describe({
			description:
				"Lucky Coins only, 18 and over. More coins can follow on the same option until the bets close; a bet cannot be moved or taken back.",
			errors: [
				{ code: "BET_LIMIT", status: 400 },
				{ code: "INSUFFICIENT", status: 400 },
				{ code: "INVALID_OPTION", status: 400 },
				{ code: "OWN_VOTE", status: 403 },
				{ code: "BETS_CLOSED", status: 409 },
				{ code: "OTHER_OPTION", status: 409 },
				{ code: "POOL_FULL", status: 409 },
			],
			response: placeVoteBetResultSchema,
			summary: "Bet Lucky Coins on an option of a vote",
		}),
		requireUser,
		adultGate,
		rateLimit({ key: "workshop.vote.bet", max: 40, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", placeVoteBetSchema),
		async (c) =>
			c.json(
				await placeVoteBet(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	)
	.put(
		"/:id/bets",
		describe({
			description:
				"On needs an open vote with an end date, two options and no voting tickets, that ends before the next weekly reset of Lucky Coins. Off gives every stake back.",
			errors: [
				{ code: "COINS_RESET_FIRST", status: 409 },
				{ code: "NO_END_DATE", status: 409 },
				{ code: "TICKETS_ALLOWED", status: 409 },
				{ code: "TOO_FEW_OPTIONS", status: 409 },
				{ code: "TOO_LATE", status: 409 },
				{ code: "VOTE_CLOSED", status: 409 },
			],
			response: voteBetsSwitchSchema,
			summary: "Turn the bets on a vote on or off (staff)",
		}),
		requireRole("mod"),
		idempotent(),
		validate("param", idParam),
		validate("json", voteBetsSwitchSchema),
		async (c) =>
			c.json(
				await setVoteBets(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json").on
				)
			)
	);
