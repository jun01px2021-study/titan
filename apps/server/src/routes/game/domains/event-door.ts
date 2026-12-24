// Game routes of the event door (#385, players-chat domain,
// docs/game/ARCHITECTURE.md §15.2), mounted by ./players-chat.ts behind the
// Bearer server-token middleware.
//
//   GET /events/door              when this server next lets only signed-up players in
//   GET /events/door/:steamId64   may this player join now
import {
	EventDoorPlayerResponse,
	EventDoorResponse,
	SteamId64,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { mayJoin, nextDoor } from "../../../services/events/door";
import {
	defaultLimit,
	type GameEnv,
	gameServer,
	perServerLimit,
} from "../auth";

const unix = (date: Date) => Math.floor(date.getTime() / 1000);

export const eventDoorGameRoutes = new Hono<GameEnv>()
	.get(
		"/events/door",
		describe({
			response: EventDoorResponse,
			summary: "When this server next lets only signed-up players in",
		}),
		defaultLimit,
		async (c) => {
			const door = await nextDoor(gameServer(c)._id);
			c.header("cache-control", "no-store");
			return c.json({
				door: door ? { from: unix(door.from), until: unix(door.until) } : null,
			});
		}
	)
	.get(
		"/events/door/:steamId64",
		describe({
			response: EventDoorPlayerResponse,
			summary: "May this player join the event on this server now",
		}),
		perServerLimit("game.events.door", 240),
		validate("param", z.object({ steamId64: SteamId64 })),
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			c.header("cache-control", "no-store");
			return c.json({
				allowed: await mayJoin(gameServer(c)._id, steamId64),
			});
		}
	);
