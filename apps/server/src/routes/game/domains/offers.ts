// Game API: the trade offers sent to a player (titantf/titan#1935), mounted by
// ./players-chat.ts. It only reads: accepting and declining stay on the
// website, where they ask for a Steam sign-in (ARCHITECTURE.md §9.5).
import { GameOffersResponse, SteamId64 } from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { listGameOffers } from "../../../services/game/players-chat/offers";
import { type GameEnv, perServerLimit } from "../auth";
import { assertPrivateRead } from "../private-reads";

const playerParam = validate("param", z.object({ steamId64: SteamId64 }));

export const offersGameRoutes = new Hono<GameEnv>().get(
	"/players/:steamId64/offers",
	describe({
		response: GameOffersResponse,
		summary: "Open trade offers sent to a present player",
	}),
	perServerLimit("game.offers.list", 240),
	playerParam,
	async (c) => {
		const { steamId64 } = c.req.valid("param");
		await assertPrivateRead(c, steamId64);
		const body: GameOffersResponse = await listGameOffers(steamId64);
		c.header("cache-control", "no-store");
		return c.json(body);
	}
);
