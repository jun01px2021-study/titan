// Game routes of the gifts waiting for a player (#1934, players-chat domain,
// docs/game/ARCHITECTURE.md §15.2), mounted by ./players-chat.ts behind the
// Bearer server-token middleware.
//
//   GET  /players/:steamId64/gifts        gifts a present player can open
//   POST /players/:steamId64/gifts/open   { kind, id }: opens one
//
// Opening moves items and credits to the player, so the server needs the
// `value` capability. Private-read rule for both: the server may read private
// data and the player has a session on it. A gift opens once however often
// the request comes (the website's services change its state conditionally).
import {
	GameGiftOpenBody,
	GameGiftOpenResult,
	GameGiftsResponse,
	SteamId64,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { rateLimit, validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	listGameGifts,
	openGameGift,
} from "../../../services/game/players-chat/gifts";
import { type GameEnv, perServerLimit, requireCapability } from "../auth";
import { assertPrivateRead } from "../private-reads";

const playerParam = validate("param", z.object({ steamId64: SteamId64 }));

/** One player's openings, as many a minute as the website allows them. */
const openLimit = rateLimit({
	by: (c) => `p:${c.req.param("steamId64") ?? ""}`,
	key: "game.gifts.player",
	max: 30,
	store: "memory",
	windowMs: 60_000,
});

export const giftsGameRoutes = new Hono<GameEnv>()
	.get(
		"/players/:steamId64/gifts",
		describe({
			response: GameGiftsResponse,
			summary: "Gifts a player present on this server can open",
		}),
		perServerLimit("game.gifts.list", 240),
		playerParam,
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			await assertPrivateRead(c, steamId64);
			const body: GameGiftsResponse = {
				items: await listGameGifts(steamId64),
			};
			c.header("cache-control", "no-store");
			return c.json(body);
		}
	)
	.post(
		"/players/:steamId64/gifts/open",
		describe({
			response: GameGiftOpenResult,
			summary: "Open a gift for a present player",
		}),
		requireCapability("value"),
		perServerLimit("game.gifts.open", 120),
		playerParam,
		openLimit,
		validate("json", GameGiftOpenBody),
		async (c) => {
			const { steamId64 } = c.req.valid("param");
			await assertPrivateRead(c, steamId64);
			return c.json(await openGameGift(steamId64, c.req.valid("json")));
		}
	);
