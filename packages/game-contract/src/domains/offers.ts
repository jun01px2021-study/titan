// Domain contract: the trade offers sent to a player (#1935), part of the
// players-chat domain (ARCHITECTURE.md §15.2), for `!offers`.
//
// `GET /players/:steamId64/offers` lists the open ones, as in "Received" on
// titan.tf/trading. It only reads: accepting and declining need a Steam
// sign-in on the website (ARCHITECTURE.md §9.5), which a game server cannot
// give, so the menu opens the offer there.
import { z } from "zod";

import { ObjectIdString } from "../common";

/** Most offers in one answer. */
export const GAME_OFFERS_MAX = 20;

/** One open offer, in plain words. */
export const GameOffer = z.object({
	/** Unix seconds when it lapses. */
	expiresAt: z.number().int(),
	/** Who sent it. */
	from: z.string(),
	/** What the player gets, after the trade tax; "" for nothing. */
	get: z.string(),
	/** What the player gives; "" for nothing. */
	give: z.string(),
	id: ObjectIdString,
	/** What the sender wrote with it; "" for nothing. */
	message: z.string(),
});
export type GameOffer = z.infer<typeof GameOffer>;

/** `GET /players/:steamId64/offers`: newest first. */
export const GameOffersResponse = z.object({
	items: z.array(GameOffer).max(GAME_OFFERS_MAX),
	/** The website has more than these. */
	more: z.boolean(),
});
export type GameOffersResponse = z.infer<typeof GameOffersResponse>;
