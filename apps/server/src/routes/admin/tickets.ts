// Reward tickets for staff (admin+). Mounted at /api/admin by ../admin.ts.
//
//   GET  /tickets/settings              tickets per approval, Titan+ price
//   PUT  /tickets/settings {…, reason}  change them (logged)
//
// A player's tickets are on the shared pages: the balance and ledger of the
// player (./users.ts, ./economy.ts), grants with POST /users/:id/balance.
//
// Report approvals live with the support tickets (../support/admin.ts),
// workshop acceptances with the workshop (../workshop/submissions.ts).
import {
	rewardTicketSettingsInputSchema,
	rewardTicketSettingsResponse,
} from "@hype/contracts/reward-tickets";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	getTicketSettingsView,
	saveTicketSettings,
} from "../../services/reward-tickets/settings";
import { actorOf } from "./shared";

const writeLimit = rateLimit({
	key: "admin.tickets",
	max: 30,
	store: "memory",
	windowMs: 60_000,
});

export const ticketAdminRoutes = new Hono<AppEnv>()
	.get(
		"/tickets/settings",
		describe({
			response: rewardTicketSettingsResponse,
			summary: "Reward ticket settings",
		}),
		requireRole("admin"),
		async (c) => c.json(await getTicketSettingsView())
	)
	.put(
		"/tickets/settings",
		describe({
			response: rewardTicketSettingsResponse,
			summary: "Change the reward ticket settings",
		}),
		requireRole("admin"),
		writeLimit,
		idempotent(),
		validate("json", rewardTicketSettingsInputSchema),
		async (c) =>
			c.json(await saveTicketSettings(actorOf(c), c.req.valid("json")))
	);
