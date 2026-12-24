// The tax on player trades, for staff (admin+, #147). Mounted at /api/admin by
// ../admin.ts.
//
//   GET  /trade-tax                    the setting
//   PUT  /trade-tax {percent, reason}  change it (logged)
import {
	tradeTaxInputSchema,
	tradeTaxSettingsSchema,
} from "@hype/contracts/trade-tax";
import { Hono } from "hono";

import { type AppEnv, rateLimit, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	getTradeTaxSettings,
	saveTradeTaxSettings,
} from "../../services/market/trade-tax";
import { actorOf } from "./shared";

export const tradeTaxAdminRoutes = new Hono<AppEnv>()
	.get(
		"/trade-tax",
		describe({
			response: tradeTaxSettingsSchema,
			summary: "The trade tax setting",
		}),
		requireRole("admin"),
		async (c) => c.json(await getTradeTaxSettings())
	)
	.put(
		"/trade-tax",
		describe({
			description: "0 switches the tax off. The reason goes in the staff log.",
			response: tradeTaxSettingsSchema,
			summary: "Change the trade tax",
		}),
		requireRole("admin"),
		rateLimit({
			key: "admin.trade-tax",
			max: 30,
			store: "memory",
			windowMs: 60_000,
		}),
		idempotent(),
		validate("json", tradeTaxInputSchema),
		async (c) =>
			c.json(await saveTradeTaxSettings(actorOf(c), c.req.valid("json")))
	);
