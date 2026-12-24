// The sponsor of a game server picks what it runs (titantf/titan#1746), from
// the templates staff marked. The sponsor pages are titantf/titan#672.
//   GET /api/servers/sponsor/templates             → SponsorTemplateList
//   PUT /api/servers/sponsor/servers/:id/template  { templateId } → SponsorTemplatePicked
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import { logStaffAction } from "../../services/admin/logs";
import {
	listSponsorTemplates,
	pickSponsorTemplate,
	TEMPLATE_NOT_OFFERED,
} from "../../services/servers/templates/sponsor";

const listResponse = z.object({
	items: z.array(
		z.object({
			description: z.string(),
			id: z.string(),
			mapPool: z.string().nullable(),
			name: z.string(),
		})
	),
});

export const sponsorServerRoutes = new Hono<AppEnv>()
	.get(
		"/templates",
		describe({
			response: listResponse,
			summary: "The server templates a sponsor can pick",
		}),
		requireUser,
		async (c) => c.json(await listSponsorTemplates())
	)
	.put(
		"/servers/:id/template",
		describe({
			errors: [TEMPLATE_NOT_OFFERED],
			response: z.object({ serverId: z.string(), templateId: z.string() }),
			summary: "Put a server I sponsor on a template (at its next map change)",
		}),
		requireUser,
		rateLimit({ key: "servers.sponsor", max: 30, windowMs: 60 * 60_000 }),
		idempotent({ required: false }),
		validate("param", z.object({ id: objectId })),
		validate("json", z.object({ templateId: objectId })),
		async (c) =>
			c.json(
				await pickSponsorTemplate(
					currentUser(c).id,
					c.req.valid("param").id,
					c.req.valid("json").templateId,
					// In the staff log too: staff see why a server changed template.
					(action, session) =>
						logStaffAction(staffActorOf(c), action, { session })
				)
			)
	);
