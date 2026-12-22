// Staff roles (legacy manage.php). Stored in the core RoleGrant; see
// services/admin/staff.ts. Every change is in the staff audit log and is
// pushed to the online servers it covers (services/admin/staff-sync.ts).
import { hasRole } from "@hype/auth/lib/roles";
import { staffInputSchema, staffReasonSchema } from "@hype/contracts/admin";
import { Hono } from "hono";

import {
	type AppEnv,
	badRequest,
	currentUser,
	HttpError,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { logStaffAction } from "../../services/admin/logs";
import {
	listServerChoices,
	scopeLabel,
} from "../../services/admin/server-choices";
import {
	DEFAULT_STAFF_FLAGS,
	removeStaff,
	upsertStaff,
} from "../../services/admin/staff";
import { queueStaffRefresh } from "../../services/admin/staff-sync";
import { listTeam } from "../../services/admin/team";
import { staffListSchema, staffServerChoicesSchema } from "./people-schemas";
import { actorOf, idParam, loadTarget, targetLabel } from "./shared";

export const staffRoutes = new Hono<AppEnv>()
	/** GET /api/admin/staff — mod+: the team with levels; root also gets each role's settings. */
	.get(
		"/staff",
		describe({
			response: staffListSchema,
			summary:
				"The team: every staff member with their Team levels; owners also get each role's settings",
			tags: ["admin"],
		}),
		requireRole("mod"),
		async (c) =>
			c.json({
				items: await listTeam({ manage: hasRole(currentUser(c).role, "root") }),
			})
	)
	/** GET /api/admin/staff/servers — mod+: servers and modes of the scope pickers (bans, admin grants). */
	.get(
		"/staff/servers",
		describe({
			response: staffServerChoicesSchema,
			summary: "Servers and modes a ban or an admin grant can be limited to",
			tags: ["admin"],
		}),
		requireRole("mod"),
		async (c) => c.json(await listServerChoices())
	)
	/** PUT /api/admin/staff/:id { role, nickname, flags?, expiresAt?, servers? } — root: add or edit a staff role. */
	.put(
		"/staff/:id",
		requireRole("root"),
		idempotent(),
		validate("param", idParam),
		validate("json", staffInputSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const body = c.req.valid("json");
			if (id === currentUser(c).id) {
				throw new HttpError(
					400,
					"CANNOT_MODIFY_SELF",
					"You cannot change your own role"
				);
			}
			if (body.expiresAt && body.expiresAt.getTime() <= Date.now()) {
				throw badRequest("Expiry must be in the future");
			}
			const target = await loadTarget(id);
			const staff = await upsertStaff(id, target.steamId, {
				expiresAt: body.expiresAt ?? null,
				flags: body.flags ?? DEFAULT_STAFF_FLAGS,
				nickname: body.nickname,
				role: body.role,
				servers: body.servers,
			});
			const actor = actorOf(c);
			await logStaffAction(
				actor,
				`set role of ${targetLabel(target, id)} to ${staff.role} (${staff.flags}) on ${await scopeLabel(staff.servers)}${body.expiresAt ? ` until ${body.expiresAt.toISOString()}` : ""}`
			);
			// Empty previousServers: the player had no staff flags anywhere.
			const scopes = staff.previousServers.length
				? [staff.previousServers, staff.servers]
				: [staff.servers];
			const refreshed = await queueStaffRefresh(scopes, {
				steamId: actor.steamId,
				userId: actor.id,
			});
			return c.json({ refreshed: refreshed.length, staff });
		}
	)
	/** DELETE /api/admin/staff/:id { reason } — root: remove a staff role. */
	.delete(
		"/staff/:id",
		requireRole("root"),
		idempotent(),
		validate("param", idParam),
		validate("json", staffReasonSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const { reason } = c.req.valid("json");
			if (id === currentUser(c).id) {
				throw new HttpError(
					400,
					"CANNOT_MODIFY_SELF",
					"You cannot change your own role"
				);
			}
			const target = await loadTarget(id);
			const servers = await removeStaff(id, target.steamId);
			const actor = actorOf(c);
			await logStaffAction(
				actor,
				`removed the ${target.role ?? "user"} role of ${targetLabel(target, id)} (${reason})`
			);
			const refreshed = await queueStaffRefresh([servers], {
				steamId: actor.steamId,
				userId: actor.id,
			});
			return c.json({ ok: true, refreshed: refreshed.length });
		}
	);
