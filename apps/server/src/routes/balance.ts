// Balance Workshop for players (titantf/titan#1706).
//
//   GET    /api/balance/:list                  the weapons as servers load them
//   GET    /api/balance/:list/suggestions      suggested changes, 20 a page
//   POST   /api/balance/:list/suggestions      suggest a change of one weapon
//   GET    /api/balance/places                 how many more you can suggest
//   GET    /api/balance/suggestions/:id
//   PUT    /api/balance/suggestions/:id        change your own, for 24 hours
//   DELETE /api/balance/suggestions/:id        take back your own
//   PUT    /api/balance/suggestions/:id/vote   { value: 1 | -1 | 0 }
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
	BALANCE_EDIT_OVER,
	BALANCE_NOT_YOURS,
	editSuggestion,
	withdrawSuggestion,
} from "../services/balance/own-suggestion";
import {
	BALANCE_OPEN_LIMIT,
	BALANCE_OWN,
	BALANCE_SUGGESTED,
	BALANCE_VOTE_OVER,
	balanceLive,
	createSuggestion,
	listSuggestions,
	suggestionDetail,
	suggestionPlaces,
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

const reasonBody = text(BALANCE_REASON_MAX).pipe(
	z.string().min(1, "Say why it should change")
);

export const balanceRoutes = new Hono<AppEnv>()
	.get(
		"/places",
		describe({
			response: z.object({
				max: z.number().int().nullable(),
				open: z.number().int(),
			}),
			summary:
				"How many suggestions you have open to votes, and how many you can have (null: no limit)",
		}),
		requireUser,
		async (c) => c.json(await suggestionPlaces(actorOf(c)))
	)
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
		"/suggestions/:id",
		describe({
			errors: [
				BALANCE_NOT_YOURS,
				BALANCE_EDIT_OVER,
				BALANCE_VOTE_OVER,
				BALANCE_CHANGED,
				BALANCE_SAME,
				BALANCE_SUGGESTED,
			],
			response: suggestionResponse,
			summary:
				"Change your own suggestion in its first 24 hours; its vote starts again",
		}),
		requireUser,
		rateLimit({ key: "balance.suggest", max: 10, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({
				attributes: attributesBody,
				base: versionNumber,
				reason: reasonBody,
			})
		),
		async (c) =>
			c.json(
				await editSuggestion(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	)
	.delete(
		"/suggestions/:id",
		describe({
			errors: [BALANCE_NOT_YOURS, BALANCE_VOTE_OVER],
			response: suggestionResponse,
			summary: "Take back your own suggestion while its vote runs",
		}),
		requireUser,
		rateLimit({ key: "balance.suggest", max: 10, windowMs: 60_000 }),
		idempotent({ required: false }),
		validate("param", idParam),
		async (c) =>
			c.json(await withdrawSuggestion(actorOf(c), c.req.valid("param").id))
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
				reason: reasonBody,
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
