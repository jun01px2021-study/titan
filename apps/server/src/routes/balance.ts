// Balance Workshop for players (titantf/titan#1706).
//
//   GET  /api/balance/:list                    the weapons as servers load them
//   GET  /api/balance/:list/suggestions        suggested changes, 20 a page
//   POST /api/balance/:list/suggestions        suggest a change of one weapon
//   GET  /api/balance/suggestions/:id
//   PUT  /api/balance/suggestions/:id/vote     { value: 1 | -1 | 0 }
//
// Nothing here changes what servers load: staff accept a change that passed
// its vote (./servers/admin/balance-suggestions.ts).
import {
	BALANCE_REASON_MAX,
	BALANCE_SUGGESTION_SORTS,
	BALANCE_SUGGESTION_VIEWS,
} from "@hype/contracts/balance/suggestions";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, rateLimit, requireUser, validate } from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import {
	BALANCE_OPEN_LIMIT,
	BALANCE_OWN,
	BALANCE_SUGGESTED,
	BALANCE_VOTE_OVER,
	balanceLive,
	createSuggestion,
	listSuggestions,
	suggestionDetail,
	voteOnSuggestion,
} from "../services/balance/suggestions";
import { BALANCE_CHANGED, BALANCE_SAME } from "../services/balance/versions";
import {
	attributesBody,
	change,
	listParam,
	suggestionResponse,
	versionNumber,
	weaponId,
} from "./balance-schemas";
import { actorOf, idParam, optionalActor, text } from "./workshop/schemas";
import { pageQuery, voteBody, voteResponse } from "./workshop/social-schemas";

const suggestionsQuery = pageQuery.extend({
	sort: z.enum(BALANCE_SUGGESTION_SORTS).default("new"),
	view: z.enum(BALANCE_SUGGESTION_VIEWS).default("open"),
	weapon: weaponId.optional(),
});

export const balanceRoutes = new Hono<AppEnv>()
	.get(
		"/suggestions/:id",
		describe({
			response: suggestionResponse,
			summary: "One suggested weapon change with its votes",
		}),
		validate("param", idParam),
		async (c) =>
			c.json(await suggestionDetail(c.req.valid("param").id, optionalActor(c)))
	)
	.put(
		"/suggestions/:id/vote",
		describe({
			errors: [BALANCE_OWN, BALANCE_VOTE_OVER],
			response: voteResponse,
			summary: "Vote for or against a suggested weapon change, or clear it",
		}),
		requireUser,
		rateLimit({ key: "balance.vote", max: 60, windowMs: 60_000 }),
		idempotent({ required: false }),
		validate("param", idParam),
		validate("json", voteBody),
		async (c) =>
			c.json(
				await voteOnSuggestion(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json").value
				)
			)
	)
	.get(
		"/:list",
		describe({
			response: z.object({
				changes: z.array(change),
				open: z.array(z.object({ id: z.string(), weapon: z.string() })),
				version: versionNumber,
				voted: z.array(z.string()),
			}),
			summary:
				"The weapons of a list that differ from its config file, and the open votes",
		}),
		validate("param", listParam),
		async (c) => c.json(await balanceLive(c.req.valid("param").list))
	)
	.get(
		"/:list/suggestions",
		describe({
			response: z.object({
				items: z.array(suggestionResponse),
				limit: z.number().int(),
				page: z.number().int(),
				pages: z.number().int(),
				total: z.number().int(),
			}),
			summary: "Suggested weapon changes: open, passed or decided",
		}),
		validate("param", listParam),
		validate("query", suggestionsQuery),
		async (c) =>
			c.json(
				await listSuggestions(
					c.req.valid("param").list,
					c.req.valid("query"),
					optionalActor(c)
				)
			)
	)
	.post(
		"/:list/suggestions",
		describe({
			errors: [
				BALANCE_CHANGED,
				BALANCE_SAME,
				BALANCE_SUGGESTED,
				BALANCE_OPEN_LIMIT,
			],
			response: suggestionResponse,
			summary: "Suggest a change of one weapon for players to vote on",
		}),
		requireUser,
		rateLimit({ key: "balance.suggest", max: 10, windowMs: 60_000 }),
		idempotent(),
		validate("param", listParam),
		validate(
			"json",
			z.object({
				attributes: attributesBody,
				base: versionNumber,
				id: weaponId,
				reason: text(BALANCE_REASON_MAX).pipe(
					z.string().min(1, "Say why the weapon should change")
				),
			})
		),
		async (c) =>
			c.json(
				await createSuggestion(
					actorOf(c),
					c.req.valid("param").list,
					c.req.valid("json")
				)
			)
	);
