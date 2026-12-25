// Game API: a player's own guild (titantf/titan#1936), mounted by
// ./players-chat.ts. Answering an invite is ./guild-invites.ts.
import { GameGuildResponse, SteamId64 } from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { gameGuild } from "../../../services/game/players-chat/guild";
import { type GameEnv, gameServer, perServerLimit } from "../auth";
import { assertPrivateRead } from "../private-reads";

const playerParam = validate("param", z.object({ steamId64: SteamId64 }));

export const guildGameRoutes = new Hono<GameEnv>().get(
	"/players/:steamId64/guild",
	describe({
		response: GameGuildResponse,
		summary: "Guild of a present player: contracts and who plays now",
	}),
	perServerLimit("game.guild.read", 240),
	playerParam,
	async (c) => {
		const { steamId64 } = c.req.valid("param");
		await assertPrivateRead(c, steamId64);
		const body: GameGuildResponse = await gameGuild(
			steamId64,
			String(gameServer(c)._id)
		);
		c.header("cache-control", "no-store");
		return c.json(body);
	}
);
