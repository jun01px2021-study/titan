/**
 * The coinflip, the giveaway and the farm a share card shows, read without a session.
 * An open one changes, so its read is reused no longer than the card itself
 * (CARD_CACHE). Null when the address is malformed, the API has no such
 * record (a cancelled coinflip is deleted, a private or banned player has no
 * farm to visit) or it closed without a flip.
 */
import type { GiveawayDetail } from "@hype/contracts/casino";
import type { CoinflipDetail } from "@hype/contracts/coinflip";
import type { FarmVisit } from "@hype/contracts/farm-world";

import { coinflipCard, coinflipNumber } from "./coinflip-model";
import type { DetailCardModel } from "./detail-card";
import { FARM_STEAM_ID_RE, farmCard } from "./farm-model";
import { GIVEAWAY_ID_RE, giveawayCard } from "./giveaway-model";
import { cardRead } from "./read";
import { CARD_CACHE } from "./theme";

export async function loadCoinflip(
	segment: string | undefined
): Promise<DetailCardModel | null> {
	const number = coinflipNumber(segment);
	if (number === null) {
		return null;
	}
	const cf = await cardRead<CoinflipDetail>(
		`/api/coinflip/coinflips/${number}`,
		CARD_CACHE.coinflip
	);
	return cf ? coinflipCard(cf) : null;
}

export async function loadGiveaway(
	id: string | undefined
): Promise<DetailCardModel | null> {
	if (!(id && GIVEAWAY_ID_RE.test(id))) {
		return null;
	}
	const giveaway = await cardRead<GiveawayDetail>(
		`/api/casino/giveaways/${id}`,
		CARD_CACHE.giveaway
	);
	return giveaway ? giveawayCard(giveaway) : null;
}

export async function loadFarm(
	steamId: string | undefined
): Promise<DetailCardModel | null> {
	if (!(steamId && FARM_STEAM_ID_RE.test(steamId))) {
		return null;
	}
	const farm = await cardRead<FarmVisit>(
		`/api/farm/world/${steamId}`,
		CARD_CACHE.farm
	);
	return farm ? farmCard(farm) : null;
}
