// Game domain router: challenge cards (#111), part of challenges-contracts.
// Mounted by ../index.ts at /api/game/v1 behind the Bearer server-token
// middleware. What players do with a card are the `cards.*` events.
//
//   GET /players/:steamId64/challenge-cards?tab=&q=   one list of the in-game browser
//   GET /challenge-cards/objectives                   what a new card can ask for
import {
	CARD_GAME_LIMITS,
	CARD_GAME_TABS,
	CardGameList,
	CardGameObjectives,
	SteamId64,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { cardObjectives } from "../../../services/challenge-cards/cards";
import { cardList } from "../../../services/challenge-cards/lists";
import { type GameEnv, perServerLimit } from "../auth";
import { privatePlayer } from "../private-reads";

const TAGS = ["game"];
const ERRORS = [
	{ code: "PLAYER_NOT_FOUND", status: 404 },
	{ code: "NOT_PRESENT", status: 403 },
	{ code: "FORBIDDEN_CAPABILITY", status: 403 },
] as const;

const listQuery = z.object({
	// The game counts characters, zod counts UTF-16 units: room for both.
	q: z
		.string()
		.trim()
		.max(CARD_GAME_LIMITS.searchMax * 2)
		.default(""),
	tab: z.enum(CARD_GAME_TABS).default("trending"),
});

export const challengeCardsGameRoutes = new Hono<GameEnv>()
	.get(
		"/players/:steamId64/challenge-cards",
		describe({
			errors: [...ERRORS],
			response: CardGameList,
			summary: "A list of challenge cards with the player's own progress",
			tags: TAGS,
		}),
		perServerLimit("game.cards", 600),
		validate("param", z.object({ steamId64: SteamId64 })),
		validate("query", listQuery),
		async (c) => {
			const { q, tab } = c.req.valid("query");
			const { userId } = await privatePlayer(c, c.req.valid("param").steamId64);
			c.header("cache-control", "no-store");
			return c.json(await cardList(userId, tab, q));
		}
	)
	.get(
		"/challenge-cards/objectives",
		describe({
			response: CardGameObjectives,
			summary: "The objectives a challenge card can have, with goal ranges",
			tags: TAGS,
		}),
		perServerLimit("game.cards.objectives", 300),
		async (c) => c.json({ items: await cardObjectives() })
	);
