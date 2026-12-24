// Game routes of the in-game guild invites (#718, players-chat domain,
// docs/game/ARCHITECTURE.md §15.2), mounted by ./players-chat.ts behind the
// Bearer server-token middleware.
//
//   GET  /players/:steamId64/guild-invites          open invites of a present player
//   POST /players/:steamId64/guild-invites/answer   { tag, accept } for that player
//
// Private-read rule: the server may read private data and the player has a
// session on it. Business outcomes answer 200 with a status.
import {
	GameGuildInviteAnswerBody,
	GameGuildInviteResult,
	GameGuildInvitesResponse,
	SteamId64,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { rateLimit, validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	answerGuildInvite,
	listGuildInvites,
} from "../../../services/game/players-chat/guild-invites";
import { type GameEnv, perServerLimit } from "../auth";
import { assertPrivateRead } from "../private-reads";

const playerParam = validate("param", z.object({ steamId64: SteamId64 }));

/** One player's answers, as many a minute as the website allows them. */
const answerLimit = rateLimit({
	by: (c) => `p:${c.req.param("steamId64") ?? ""}`,
	key: "game.guildInvites.player",
	max: 30,
	store: "memory",
	windowMs: 60_000,
});

export const guildInvitesGameRoutes = new Hono<GameEnv>()
	.get(
		"/players/:steamId64/guild-invites",
		describe({
			response: GameGuildInvitesResponse,
			summary: "Open guild invites of a player present on this server",
		}),
		perServerLimit("game.guildInvites.list", 240),
		playerParam,
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			await assertPrivateRead(c, steamId64);
			const body: GameGuildInvitesResponse = {
				items: await listGuildInvites(steamId64),
			};
			c.header("cache-control", "no-store");
			return c.json(body);
		}
	)
	.post(
		"/players/:steamId64/guild-invites/answer",
		describe({
			response: GameGuildInviteResult,
			summary: "Accept or decline a guild invite for a present player",
		}),
		perServerLimit("game.guildInvites.answer", 120),
		playerParam,
		answerLimit,
		validate("json", GameGuildInviteAnswerBody),
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			const { accept, tag } = c.req.valid("json");
			await assertPrivateRead(c, steamId64);
			const body: GameGuildInviteResult = await answerGuildInvite(
				steamId64,
				tag,
				accept
			);
			return c.json(body);
		}
	);
