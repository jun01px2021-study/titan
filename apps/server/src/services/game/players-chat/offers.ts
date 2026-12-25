// The trade offers sent to a player, in game (#1935), for `!offers`: the open
// offers of "Received" on titan.tf/trading, in plain words. Reading only:
// accept and decline need a Steam sign-in on the website
// (lib/in-game/refused-writes.ts). The route has already checked that the
// player is on the calling server.
import type { TradeOffer } from "@hype/contracts/market";
import { ProfileModel } from "@hype/db";
import {
	GAME_OFFERS_MAX,
	type GameOffer,
	type GameOffersResponse,
} from "@hype/game-contract";

import { listOffers } from "../../market/trade-views";
import { giftWords, gives, sideWords } from "./gift-sources";
import { stripGameMarkup } from "./util";

/** Offers read to fill one answer: some of them may have lapsed. */
const OFFERS_READ = 50;
/** Longest name, list of what one side gives, and message, in characters. */
const NAME_MAX = 64;
const SIDE_MAX = 600;
const MESSAGE_MAX = 500;

const toGameOffer = (offer: TradeOffer): GameOffer => ({
	expiresAt: Math.floor(new Date(offer.expiresAt).getTime() / 1000),
	from: stripGameMarkup(offer.sender.user.name, NAME_MAX),
	get: gives(offer.sender) ? stripGameMarkup(giftWords(offer), SIDE_MAX) : "",
	give: stripGameMarkup(sideWords(offer.partner), SIDE_MAX),
	id: offer.id,
	message: stripGameMarkup(offer.message, MESSAGE_MAX),
});

/** The open offers sent to the player, newest first. */
export async function listGameOffers(
	steamId: string,
	now = new Date()
): Promise<GameOffersResponse> {
	const profile = await ProfileModel.findOne({ steamId })
		.select({ userId: 1 })
		.lean();
	if (!profile?.userId) {
		return { items: [], more: false };
	}
	const { items, nextCursor } = await listOffers(
		String(profile.userId),
		"received",
		undefined,
		OFFERS_READ
	);
	const open = items.filter((offer) => new Date(offer.expiresAt) > now);
	return {
		items: open.slice(0, GAME_OFFERS_MAX).map(toGameOffer),
		more: open.length > GAME_OFFERS_MAX || nextCursor !== null,
	};
}
