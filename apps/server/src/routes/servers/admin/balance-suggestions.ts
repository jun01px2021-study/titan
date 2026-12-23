// Weapon changes players voted for (titantf/titan#1706). Admins accept one,
// as suggested or with other values: it is the next version of the list, and
// servers load it at their next map change. Mods decline one, or take an open
// one off the site. The lists of them are public: GET /api/balance/:list/suggestions.
import { BALANCE_NOTE_MAX } from "@hype/contracts/balance/lists";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, requireRole, validate } from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import {
	acceptSuggestion,
	BALANCE_DECIDED,
	declineSuggestion,
} from "../../../services/balance/suggestion-decisions";
import {
	BALANCE_CHANGED,
	BALANCE_SAME,
} from "../../../services/balance/versions";
import {
	attributesBody,
	listResponse,
	suggestionResponse,
	versionNumber,
} from "../../balance-schemas";
import { actorOf } from "../../workshop/schemas";
import { logBalanceAs } from "./balance";
import { idParam, text } from "./shared";

export const balanceSuggestionRoutes = new Hono<AppEnv>()
	.post(
		"/balance/suggestions/:id/accept",
		describe({
			errors: [BALANCE_CHANGED, BALANCE_DECIDED, BALANCE_SAME],
			response: listResponse,
			summary: "Accept a voted weapon change (loads at the next map change)",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({
				attributes: attributesBody.optional(),
				base: versionNumber,
				note: text(BALANCE_NOTE_MAX).default(""),
			})
		),
		async (c) =>
			c.json(
				await acceptSuggestion({
					...c.req.valid("json"),
					id: c.req.valid("param").id,
					log: logBalanceAs(c),
					staff: actorOf(c),
				})
			)
	)
	.post(
		"/balance/suggestions/:id/decline",
		describe({
			errors: [BALANCE_DECIDED],
			response: suggestionResponse,
			summary: "Decline a suggested weapon change, open or voted for",
		}),
		requireRole("mod"),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({
				reason: text(BALANCE_NOTE_MAX).pipe(
					z.string().min(1, "Say why, for the player")
				),
			})
		),
		async (c) =>
			c.json(
				await declineSuggestion({
					id: c.req.valid("param").id,
					log: logBalanceAs(c),
					reason: c.req.valid("json").reason,
					staff: actorOf(c),
				})
			)
	);
