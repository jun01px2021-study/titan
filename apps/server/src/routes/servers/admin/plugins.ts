// The plugins of each game server (titantf/titan#690): mods see what each
// server last reported and what is off. Nothing is switched here: a plugin goes
// on or off in the All servers template, a template or a server's exceptions
// (./configs, ./templates, titantf/titan#1746).
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, requireRole, validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { staffPlaceShape } from "../../../services/servers/format";
import {
	listPluginServers,
	serverPlugins,
} from "../../../services/servers/plugins";
import { idParam } from "./shared";

const STATUSES = ["running", "failed", "disabled"] as const;

const summaryResponse = z.object({
	...staffPlaceShape,
	counts: z.record(z.enum(STATUSES), z.number().int()),
	enabled: z.boolean(),
	id: z.string(),
	offCount: z.number().int(),
	pending: z.number().int(),
	readAt: z.string().nullable(),
	readRevision: z.number().int().nullable(),
	reportedAt: z.string().nullable(),
	revision: z.number().int(),
	template: z.object({ id: z.string(), name: z.string() }).nullable(),
});
const listResponse = z.object({ items: z.array(summaryResponse) });
const pluginsResponse = z.object({
	plugins: z.array(
		z.object({
			core: z.boolean(),
			error: z.string(),
			file: z.string(),
			name: z.string(),
			offFrom: z.enum(["all", "server", "template"]).nullable(),
			pending: z.boolean(),
			status: z.enum(STATUSES).nullable(),
			switchable: z.boolean(),
			version: z.string(),
			wantedOff: z.boolean(),
		})
	),
	server: summaryResponse,
});

export const pluginRoutes = new Hono<AppEnv>()
	.get(
		"/plugins",
		describe({
			response: listResponse,
			summary: "Game servers with a summary of their last plugin report",
		}),
		requireRole("mod"),
		async (c) => c.json(await listPluginServers())
	)
	.get(
		"/plugins/:id",
		describe({
			response: pluginsResponse,
			summary: "The plugins of one game server, and which are off and where",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => c.json(await serverPlugins(c.req.valid("param").id))
	);
