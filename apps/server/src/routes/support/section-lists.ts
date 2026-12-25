// Titanium item requests and server orders on the staff console (#1629;
// services/support/section-lists.ts). Mounted at /api/support/admin by
// ../support.ts. One is opened, answered and closed at /tickets/:number.
//
//   GET /titanium-requests?status&q&sort&cursor   mod
//   GET /server-orders?status&q&sort&cursor       mod
import {
	sectionListQuery,
	sectionListResponse,
} from "@hype/contracts/support-sections";
import { Hono } from "hono";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { listSection } from "../../services/support/section-lists";

const errors = [{ code: "INVALID_CURSOR", status: 400 }];

export const sectionListRoutes = new Hono<AppEnv>()
	.get(
		"/titanium-requests",
		describe({
			errors,
			response: sectionListResponse,
			summary: "Requests for a Titanium item, newest first",
		}),
		requireRole("mod"),
		validate("query", sectionListQuery),
		async (c) => c.json(await listSection("titanium", c.req.valid("query")))
	)
	.get(
		"/server-orders",
		describe({
			errors,
			response: sectionListResponse,
			summary: "Orders of sponsored servers with their conversation",
		}),
		requireRole("mod"),
		validate("query", sectionListQuery),
		async (c) => c.json(await listSection("order", c.req.valid("query")))
	);
