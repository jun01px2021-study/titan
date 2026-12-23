// Withdrawal requirements for staff (admin+). Mounted at /api/admin by
// ../admin.ts.
//
//   GET  /withdrawals/settings              what a player needs, the daily limit
//   PUT  /withdrawals/settings {…, reason}  change them (logged)
import {
	withdrawalSettingsInputSchema,
	withdrawalSettingsResponse,
} from "@hype/contracts/withdrawal-requirements";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	getWithdrawalSettingsView,
	saveWithdrawalSettings,
} from "../../services/commerce/withdrawal-settings";
import { actorOf } from "./shared";

const writeLimit = rateLimit({
	key: "admin.withdrawals",
	max: 30,
	store: "memory",
	windowMs: 60_000,
});

export const withdrawalAdminRoutes = new Hono<AppEnv>()
	.get(
		"/withdrawals/settings",
		describe({
			response: withdrawalSettingsResponse,
			summary: "Withdrawal requirements",
		}),
		requireRole("admin"),
		async (c) => c.json(await getWithdrawalSettingsView())
	)
	.put(
		"/withdrawals/settings",
		describe({
			response: withdrawalSettingsResponse,
			summary: "Change the withdrawal requirements",
		}),
		requireRole("admin"),
		writeLimit,
		idempotent(),
		validate("json", withdrawalSettingsInputSchema),
		async (c) =>
			c.json(await saveWithdrawalSettings(actorOf(c), c.req.valid("json")))
	);
