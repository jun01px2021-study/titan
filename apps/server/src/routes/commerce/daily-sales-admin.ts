// Staff side of the shop's daily deals, mounted at
// /api/commerce/admin/daily-sales (root, like an item's own sale).
//
// GET  /          settings, today's deals and the last days
// PUT  /settings  number of items, discount range, on or off
// POST /reroll    replace today's deals with new random ones
import {
	dailySaleSettingsSchema,
	dailySalesAdminSchema,
} from "@hype/contracts/daily-sales";
import { Hono } from "hono";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import {
	getDailySalesAdmin,
	rerollDailySales,
	updateDailySaleSettings,
} from "../../services/commerce/daily-sales";

const TAGS = ["commerce"];

export const dailySalesAdminRoutes = new Hono<AppEnv>()
	.use(requireRole("root"))
	.get(
		"/",
		describe({
			response: dailySalesAdminSchema,
			summary: "Daily shop deals: settings, today's items and the last days",
			tags: TAGS,
		}),
		async (c) => c.json(await getDailySalesAdmin())
	)
	.put(
		"/settings",
		describe({
			errors: [{ code: "UNKNOWN_CATEGORY", status: 400 }],
			response: dailySalesAdminSchema,
			summary: "Change the daily shop deals or turn them off",
			tags: TAGS,
		}),
		idempotent(),
		validate("json", dailySaleSettingsSchema),
		async (c) =>
			c.json(
				await updateDailySaleSettings(staffActorOf(c), c.req.valid("json"))
			)
	)
	.post(
		"/reroll",
		describe({
			errors: [{ code: "DAILY_SALES_OFF", status: 409 }],
			response: dailySalesAdminSchema,
			summary: "Replace today's shop deals with new random ones",
			tags: TAGS,
		}),
		idempotent(),
		async (c) => c.json(await rerollDailySales(staffActorOf(c)))
	);
