// "Send trade offer" in a player's menus (#1738): which of the two choices, On
// Titan and On Steam, the viewer gets, and the player's Steam trade link on
// the click. The options never carry a link or a secret.
import type { SteamTradeLink, TradeOfferOptions } from "@hype/contracts/market";
import { ProfileModel } from "@hype/db";

import { safeSteamTradeUrl } from "../game/items/trade";

import { type Actor, MarketError, type ObjectId } from "./common";
import { isOfferedTo, offerChoice, offerRelation } from "./offer-rules";
import { transferBlocked } from "./transfer-guard";

type Viewer = Pick<Actor, "steamId" | "userId">;

interface OfferProfile {
	settings?: {
		privateInventory?: boolean;
		tradeOffersSteam?: string;
		tradeOffersTitan?: string;
	};
	steamId: string;
	tradeUrl?: string;
	userId: ObjectId;
}

/** What the viewer may use, with the Steam link beside it (server only). */
async function readOptions(viewer: Viewer, steamId: string) {
	const closed: TradeOfferOptions = {
		partner: null,
		steam: false,
		titan: false,
	};
	const profile = await ProfileModel.findOne(
		{ steamId },
		{
			"settings.privateInventory": 1,
			"settings.tradeOffersSteam": 1,
			"settings.tradeOffersTitan": 1,
			steamId: 1,
			tradeUrl: 1,
			userId: 1,
		}
	).lean<OfferProfile>();
	if (!profile || String(profile.userId) === String(viewer.userId)) {
		return { options: closed, url: "" };
	}
	const [banned, relation] = await Promise.all([
		transferBlocked(
			[viewer, { steamId: profile.steamId, userId: profile.userId }],
			new Date()
		),
		offerRelation(viewer.userId, profile.userId),
	]);
	if (banned.includes(true)) {
		return { options: closed, url: "" };
	}
	const { settings } = profile;
	const url = isOfferedTo(offerChoice(settings?.tradeOffersSteam), relation)
		? safeSteamTradeUrl(profile.tradeUrl)
		: "";
	// Nobody can trade on Titan with a private inventory, whatever the choice.
	const titan =
		!settings?.privateInventory &&
		isOfferedTo(offerChoice(settings?.tradeOffersTitan), relation);
	const options: TradeOfferOptions = {
		partner: titan ? String(profile.userId) : null,
		steam: url !== "",
		titan,
	};
	return { options, url };
}

/** The rows of "Send trade offer" for this viewer; all off when in doubt. */
export async function tradeOfferOptions(
	viewer: Viewer,
	steamId: string
): Promise<TradeOfferOptions> {
	return (await readOptions(viewer, steamId)).options;
}

/** The player's Steam trade link, on the click of a viewer who may use it. */
export async function steamTradeLink(
	viewer: Viewer,
	steamId: string
): Promise<SteamTradeLink> {
	const { url } = await readOptions(viewer, steamId);
	if (!url) {
		throw new MarketError(
			403,
			"OFFERS_CLOSED",
			"This player does not take Steam trade offers from you."
		);
	}
	return { url };
}
