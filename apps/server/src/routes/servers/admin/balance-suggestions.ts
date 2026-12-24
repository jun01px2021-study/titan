// Weapon changes players voted for (titantf/titan#1706). The staff vote accepts
// or declines them (/api/admin/workshop-reviews); admins may give one other
// values first. Mods take an open one off the site. The lists of them are
// public: GET /api/balance/:list/suggestions.
import { BALANCE_NOTE_MAX } from "@hype/contracts/balance/lists";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, requireRole, validate } from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import { staffActorOf } from "../../../lib/staff-audit";
import {
	BALANCE_DECIDED,
	BALANCE_OWN_VALUES,
	declineSuggestion,
	proposeSuggestionValues,
} from "../../../services/balance/suggestion-decisions";
import {
	BALANCE_CHANGED,
	BALANCE_SAME,
} from "../../../services/balance/versions";
import {
	attributesBody,
	suggestionResponse,
	versionNumber,
} from "../../balance-schemas";
import { actorOf } from "../../workshop/schemas";
import { logBalanceAs } from "./balance";
import { idParam, text } from "./shared";

export const balanceSuggestionRoutes = new Hono<AppEnv>()
	.put(
		"/balance/suggestions/:id/proposal",
		describe({
			errors: [
				BALANCE_CHANGED,
				BALANCE_DECIDED,
				BALANCE_OWN_VALUES,
				BALANCE_SAME,
			],
			response: z.object({ reviewId: z.string() }),
			summary:
				"Set other values for a voted weapon change (staff vote on them)",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({
				attributes: attributesBody,
				base: versionNumber,
				note: text(BALANCE_NOTE_MAX).default(""),
			})
		),
		async (c) =>
			c.json(
				await proposeSuggestionValues(
					staffActorOf(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	)
	.post(
		"/balance/suggestions/:id/decline",
		describe({
			errors: [BALANCE_DECIDED],
			response: suggestionResponse,
			summary: "Take a suggested weapon change off the player vote",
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
