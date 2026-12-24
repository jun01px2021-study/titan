// Game domain router: the in-game menus of website pages (titantf/titan#1954).
//
//   GET  /players/:id/menus/:menu?page=   one page of a menu, ready to draw
//   POST /player-menu                     the row a player picked
//
// The player must be on the calling server. An action can pay or cost
// something, so it needs `value`, and its `key` never acts twice.
import {
	PlayerMenuActBody,
	PlayerMenuActResponse,
	PlayerMenuName,
	PlayerMenuQuery,
	PlayerMenuScreen,
	SteamId64,
} from "@hype/game-contract";
import { type Context, Hono } from "hono";
import { z } from "zod";

import { validate } from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import {
	playerMenuAct,
	playerMenuScreen,
} from "../../../services/game/player-menus";
import {
	type GameEnv,
	gameServer,
	perServerLimit,
	requireCapability,
} from "../auth";
import { privatePlayer } from "../private-reads";

export const playerMenusGameRoutes = new Hono<GameEnv>()
	.get(
		"/players/:steamId64/menus/:menu",
		describe({
			description:
				"One page of the in-game menu of a website page: its text and rows, cut to what a TF2 menu can show. `page` is empty for the first page, or `find:<text>` for what the player typed after the command. The player must be on the calling server; the menus of games of chance also need the 18+ answer.",
			errors: [
				{ code: "ADULT_CONFIRMATION_REQUIRED", status: 403 },
				{ code: "NOT_FOUND", status: 404 },
			],
			response: PlayerMenuScreen,
			summary: "One page of an in-game menu",
			tags: ["game"],
		}),
		perServerLimit("game.menus", 600),
		validate("param", z.object({ menu: PlayerMenuName, steamId64: SteamId64 })),
		validate("query", PlayerMenuQuery),
		async (c) => {
			const { menu, steamId64 } = c.req.valid("param");
			const { userId } = await privatePlayer(c, steamId64);
			return c.json(
				await playerMenuScreen(
					{ steamId: steamId64, userId },
					menu,
					c.req.valid("query").page
				)
			);
		}
	)
	.post(
		"/player-menu",
		describe({
			description:
				"Does what a menu row says, with the website's own rules, limits and prices, and answers with one chat line and the page to show. `key` is one UUID per confirm: the same one never acts twice. The player must be on the calling server.",
			errors: [
				{ code: "FORBIDDEN", status: 403 },
				{ code: "ADULT_CONFIRMATION_REQUIRED", status: 403 },
				{ code: "NOT_FOUND", status: 404 },
				{ code: "IN_PROGRESS", status: 409 },
			],
			response: PlayerMenuActResponse,
			summary: "Pick a row of an in-game menu",
			tags: ["game"],
		}),
		requireCapability("value"),
		perServerLimit("game.menus.act", 240),
		idempotent({
			key: async (c) =>
				(await c.req.json<{ key?: string }>().catch(() => null))?.key,
			subject: (c) =>
				`gs:${String(gameServer(c as unknown as Context<GameEnv>)._id)}`,
		}),
		validate("json", PlayerMenuActBody),
		async (c) => {
			const input = c.req.valid("json");
			const { userId } = await privatePlayer(c, input.steamId);
			return c.json(
				await playerMenuAct({ steamId: input.steamId, userId }, input)
			);
		}
	);
