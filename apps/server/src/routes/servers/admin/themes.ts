// The theme of each game server's map, its sky, light and fog
// (titantf/titan#330): mods see what is on and why; admins choose one for this
// map now, this map always or every map. The choice goes to the server as the
// `sm_theme` command of `!themes`. Every choice is in the staff log.
import {
	isServerTheme,
	THEME_AUTO,
	THEME_NONE,
	THEME_RANDOM,
	THEME_WHERES,
} from "@hype/contracts/staff-server-themes";
import { MapName, THEME_FROM } from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	rateLimit,
	requireRole,
	validate,
} from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import { staffActorOf } from "../../../lib/staff-audit";
import { assertServersWithinScope } from "../../../services/admin/server-scope";
import { staffPlaceShape } from "../../../services/servers/format";
import {
	chooseTheme,
	listThemeServers,
	serverTheme,
	THEME_MAP_CHANGED,
	THEME_NO_REPORT,
} from "../../../services/servers/themes";
import { idParam } from "./shared";

const stateResponse = z.object({
	...staffPlaceShape,
	always: z.string(),
	asked: z
		.object({
			answer: z.string().nullable(),
			at: z.string(),
			map: z.string(),
			theme: z.string(),
			waiting: z.boolean(),
			where: z.string(),
		})
		.nullable(),
	enabled: z.boolean(),
	every: z.string(),
	from: z.enum(THEME_FROM),
	id: z.string(),
	map: z.string(),
	next: z.string(),
	night: z.boolean(),
	now: z.string(),
	reportedAt: z.string().nullable(),
	theme: z.string(),
});
const listResponse = z.object({ items: z.array(stateResponse) });

const isChoice = (name: string) =>
	name === THEME_NONE ||
	name === THEME_RANDOM ||
	name === THEME_AUTO ||
	isServerTheme(name);

export const themeRoutes = new Hono<AppEnv>()
	.get(
		"/themes",
		describe({
			response: listResponse,
			summary: "Game servers with the sky, light and fog theme that is on",
		}),
		requireRole("mod"),
		async (c) => c.json(await listThemeServers())
	)
	.get(
		"/themes/:id",
		describe({
			response: stateResponse,
			summary: "The theme of one game server, who chose it and what is saved",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => c.json(await serverTheme(c.req.valid("param").id))
	)
	.post(
		"/themes/:id",
		describe({
			errors: [THEME_NO_REPORT, THEME_MAP_CHANGED],
			response: stateResponse,
			summary:
				"Choose the theme of one server for this map now, this map always or every map",
		}),
		requireRole("admin"),
		rateLimit({ key: "servers.themes", max: 30, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({
				map: MapName,
				theme: z.string().refine(isChoice, "Not a theme"),
				where: z.enum(THEME_WHERES),
			})
		),
		async (c) => {
			const { id } = c.req.valid("param");
			const actor = staffActorOf(c);
			// Staff limited to some servers choose only for those.
			await assertServersWithinScope(actor, [id]);
			return c.json(await chooseTheme(actor, id, c.req.valid("json")));
		}
	);
