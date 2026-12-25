// The last changes of the servers of a map pool and of a template, and
// whether each can still be undone (titantf/titan#690). The undo itself is
// POST /api/admin/logs/:id/undo: admins only, once, in the staff log.
import { highestRole } from "@hype/auth";
import {
	SERVER_CHANGE_STATES,
	type ServerChangeList,
} from "@hype/contracts/staff-server-changes";
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	requireRole,
	validate,
} from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import type { MoveKind } from "../../../services/admin/logs";
import { serverChanges } from "../../../services/servers/server-changes";
import { idParam } from "./shared";

const listResponse = z.object({
	items: z.array(
		z.object({
			by: z.string(),
			createdAt: z.string().nullable(),
			id: z.string(),
			off: z.array(z.string()),
			on: z.array(z.string()),
			state: z.enum(SERVER_CHANGE_STATES),
			undoneBy: z.string().nullable(),
		})
	),
}) satisfies z.ZodType<ServerChangeList>;

const changesOf = async (c: Context<AppEnv>, kind: MoveKind, id: string) => ({
	items: await serverChanges(kind, id, {
		role: highestRole(currentUser(c).role),
	}),
});

export const serverChangeRoutes = new Hono<AppEnv>()
	.get(
		"/map-pools/:id/server-changes",
		describe({
			response: listResponse,
			summary: "Last changes of the servers of a map pool, newest first",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) =>
			c.json(await changesOf(c, "map-pool-servers", c.req.valid("param").id))
	)
	.get(
		"/templates/:id/server-changes",
		describe({
			response: listResponse,
			summary: "Last changes of the servers of a server template, newest first",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) =>
			c.json(await changesOf(c, "template-servers", c.req.valid("param").id))
	);
