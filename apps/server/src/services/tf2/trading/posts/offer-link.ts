import { tradeOfferPartner } from "@hype/contracts/tf2-trading/steam";
import { toAccountId } from "@hype/db/lib/steamid";

import { invalidInput } from "../errors";

const isOwnOfferLink = (url: string, steamId: string): boolean =>
	tradeOfferPartner(url) === String(toAccountId(steamId));

/**
 * A trade offer link on a post must open a trade with the poster's own Steam
 * account (the one on their session), not someone else's.
 */
export function assertOwnOfferLink(
	url: string,
	steamId: string,
	path = "tradeOfferUrl"
): void {
	if (!isOwnOfferLink(url, steamId)) {
		throw invalidInput(
			"This trade offer link belongs to another Steam account",
			path
		);
	}
}

/**
 * A trade stays on the board only while its stored link still opens a trade
 * with its poster: without one nobody can answer it (#2022).
 */
export function assertAnswerable(post: {
	ownerSteamId: string;
	tradeOfferUrl?: string;
}): void {
	if (!isOwnOfferLink(post.tradeOfferUrl ?? "", post.ownerSteamId)) {
		throw invalidInput(
			"This trade has no working Steam trade link. Close it and post it again with your own link.",
			"tradeOfferUrl"
		);
	}
}
