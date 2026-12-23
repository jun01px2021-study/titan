// What a player should know before an order the bot sends an offer for: is
// their Steam backpack private, and does it hold the items? Only a hint: the
// bot looks again when it makes the offer, and Steam not answering is never a
// reason to refuse an order.
import type { BotBackpack } from "@hype/contracts/bot-exchange";

import { getProfileByUserId } from "../commerce/users";
import { defaultSteamReader } from "../tf2/steam/default-reader";
import { isTf2SteamError } from "../tf2/steam/errors";
import type { SteamItem } from "../tf2/steam/player-items";
import type { Id } from "./records";

const TF2_KEY = 5021;
const REFINED_METAL = 5002;

const tradable = (items: SteamItem[], defindex: number): number =>
	items.filter((i) => i.defindex === defindex && !i.flag_cannot_trade).length;

export async function backpackFor(userId: Id): Promise<BotBackpack> {
	const { steamId } = await getProfileByUserId(userId);
	try {
		// Fresh, so opening the backpack on Steam counts at once.
		const read = await defaultSteamReader().playerItems(steamId, {
			refresh: true,
			scope: "all",
		});
		return {
			keys: tradable(read.items, TF2_KEY),
			refined: tradable(read.items, REFINED_METAL),
			status: read.private ? "private" : "ok",
		};
	} catch (error) {
		if (isTf2SteamError(error)) {
			return { keys: 0, refined: 0, status: "unknown" };
		}
		throw error;
	}
}
