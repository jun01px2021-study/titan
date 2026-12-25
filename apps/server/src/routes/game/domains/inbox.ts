// Game routes of the in-game inbox (#1933, players-chat domain,
// docs/game/ARCHITECTURE.md §15.2), mounted by ./players-chat.ts behind the
// Bearer server-token middleware.
//
//   GET  /players/:steamId64/inbox        website notifications of a present player
//   POST /players/:steamId64/inbox/read   { id } marks one read, { all: true } all
//
// Private-read rule: the server may read private data and the player has a
// session on it.
import {
	GameInboxQuery,
	GameInboxReadBody,
	GameInboxReadResult,
	GameInboxResponse,
	SteamId64,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	listInbox,
	readInbox,
} from "../../../services/game/players-chat/inbox";
import { type GameEnv, perServerLimit } from "../auth";
import { assertPrivateRead } from "../private-reads";

const playerParam = validate("param", z.object({ steamId64: SteamId64 }));

export const inboxGameRoutes = new Hono<GameEnv>()
	.get(
		"/players/:steamId64/inbox",
		describe({
			errors: [{ code: "INVALID_CURSOR", status: 400 }],
			response: GameInboxResponse,
			summary: "Website notifications of a player present on this server",
		}),
		perServerLimit("game.inbox.list", 240),
		playerParam,
		validate("query", GameInboxQuery),
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			await assertPrivateRead(c, steamId64);
			c.header("cache-control", "no-store");
			return c.json(await listInbox(steamId64, c.req.valid("query")));
		}
	)
	.post(
		"/players/:steamId64/inbox/read",
		describe({
			response: GameInboxReadResult,
			summary: "Mark one notification of a present player read, or all of them",
		}),
		perServerLimit("game.inbox.read", 240),
		playerParam,
		validate("json", GameInboxReadBody),
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			await assertPrivateRead(c, steamId64);
			return c.json(await readInbox(steamId64, c.req.valid("json")));
		}
	);
