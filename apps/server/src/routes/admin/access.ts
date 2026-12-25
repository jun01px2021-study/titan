// Which staff role may do what (#498), the API of /admin/staff/access. Mounted
// at /api/admin by ../admin.ts:
//   GET /access                      mod   every staff route and its role
//   PUT /access/:key { role, reason } root  the lowest role of one feature
//
// Both stay on `requireRole`: changing access can't be handed out itself.
import {
	setStaffAccessSchema,
	staffAccessChangeSchema,
	staffAccessParamSchema,
	staffAccessViewSchema,
} from "@hype/contracts/staff-access-schemas";
import { Hono } from "hono";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffAccessView } from "../../lib/staff-routes";
import { saveStaffAccess } from "../../services/admin/staff-access";
import { readStaffAccess } from "../../services/core/staff-access";
import { actorOf } from "./shared";

export const accessAdminRoutes = new Hono<AppEnv>()
	/** GET /api/admin/access — staff read what they can do and who can do more. */
	.get(
		"/access",
		describe({
			response: staffAccessViewSchema,
			summary: "Which staff role may do what",
		}),
		requireRole("mod"),
		// Past the cache: after a save the page shows it, whichever process answers.
		async (c) => c.json(staffAccessView(await readStaffAccess()))
	)
	/** PUT /api/admin/access/:key — in force within `STAFF_ACCESS_CACHE_MS` everywhere. */
	.put(
		"/access/:key",
		describe({
			response: staffAccessChangeSchema,
			summary: "Change the lowest role of a staff feature",
		}),
		requireRole("root"),
		idempotent(),
		validate("param", staffAccessParamSchema),
		validate("json", setStaffAccessSchema),
		async (c) => {
			const { reason, role } = c.req.valid("json");
			return c.json(
				await saveStaffAccess(
					actorOf(c),
					c.req.valid("param").key,
					role,
					reason
				)
			);
		}
	);
