// Why a game event created an item: maps the reward kernel's `reason` to the
// cause the item history and the drops feed record, and names the server
// and map the event came from.
import type { ItemGiftVia } from "@hype/contracts/item-origin";
import type {
	ItemActivity,
	ItemSource,
	ItemSourceKind,
} from "@hype/contracts/item-source";
import { GameInstallModel } from "@hype/db";

import type { CauseServer, ItemCause } from "../../inventory";
import type { FoundVia } from "./found";
import type { EventCtx } from "./registry";
import type { ObjectId } from "./types";

type Origin = ItemCause["origin"];

/**
 * First match wins. `origin` decides the feed: drop and event are server
 * drops, chest is an unbox, reward is a reward (contracts, quests, missions,
 * battle pass, challenges, level ups, weekly play time). The kind is what the
 * player is told, so a reason that hands out items needs a row here (tested).
 */
const REASON_RULES: readonly [RegExp, Origin, ItemSourceKind][] = [
	[/^loot:/, "drop", "loot"],
	[/^Item_StackOfChests$/, "drop", "stack-of-chests"],
	[/^Item_BasketOfEggs$/, "drop", "basket-of-eggs"],
	[/^Item_Giftapult$/, "drop", "giftapult"],
	[/^Item_GiftWrap$/, "drop", "gift_wrap"],
	[/Fragment/, "chest", "fragment"],
	[/^contracts?\./, "reward", "contract"],
	[/^teamcontracts\./, "reward", "team-contract"],
	[/^quests?\./, "reward", "quest"],
	[/^missions?\./, "reward", "mission"],
	[/^mvmRecord$/, "reward", "mission"],
	[/^battlepass\./, "reward", "battlepass"],
	[/^challenges\./, "reward", "challenge"],
	[/^levelUp$/, "reward", "level-up"],
	[/^weekly-/, "reward", "weekly-playtime"],
	[/^rebirth$/, "reward", "rebirth"],
	[/^event:armageddon$/, "reward", "armageddon"],
	[/^petPresent$/, "reward", "pet-present"],
	[/^legends\.loot$/, "reward", "legend"],
	[/^(playtime|timePlayed)$/, "drop", "playtime"],
	[/^chest$/, "reward", "reward-chest"],
	[/boss|seasonal/i, "event", "boss"],
];

/** A reason nobody mapped is a reward of the event that granted it. */
export function classifyGameReason(reason: string): {
	activity: ItemActivity;
	origin: Origin;
} {
	for (const [test, origin, activity] of REASON_RULES) {
		if (test.test(reason)) {
			return { activity, origin };
		}
	}
	return { activity: "game", origin: "reward" };
}

const servers = new WeakMap<EventCtx, Promise<CauseServer>>();

/** The calling server with the map its install last reported (one read per event). */
export function causeServer(ctx: EventCtx): Promise<CauseServer> {
	let server = servers.get(ctx);
	if (!server) {
		server = GameInstallModel.findOne(
			{ installId: ctx.install.installId },
			{ map: 1 },
			{ session: ctx.session }
		)
			.lean<{ map?: string }>()
			.then((install) => ({
				id: ctx.server._id,
				map: install?.map ?? "",
				name: ctx.server.name,
			}));
		servers.set(ctx, server);
	}
	return server;
}

/** Grant reasons that hand items to other players, by how they gave them. */
const GIFT_VIA_BY_REASON: ReadonlyMap<string, ItemGiftVia> = new Map([
	["Item_BasketOfEggs", "basket-of-eggs"],
	["Item_StackOfChests", "stack-of-chests"],
	// #1351: a Giftapult fired at someone, a Gift Wrap present unwrapped.
	["Item_Giftapult", "giftapult"],
	["Item_GiftWrap", "gift_wrap"],
]);

/**
 * The cause of an item the reward kernel grants for `reason`. An item that
 * `found` says another player gave (a Basket of Eggs or Stack of Chests
 * used by someone else, #1106) is that player's gift: the copy carries the
 * gift origin and the drops feed shows it as a gift, not as a drop.
 * `earned` names what the player did when the caller knows more than `reason`.
 */
export async function gameItemCause(
	ctx: EventCtx,
	reason: string,
	{
		earned,
		found,
		sourceItemId,
	}: {
		earned?: ItemSource;
		found?: FoundVia;
		sourceItemId?: ObjectId | string;
	} = {}
): Promise<ItemCause> {
	const giverId = found?.method === "gift" ? found.from?.userId : null;
	const via = GIFT_VIA_BY_REASON.get(reason);
	return {
		...classifyGameReason(reason),
		...(earned ? { activity: earned.kind, earned } : {}),
		...(giverId && via
			? { actorId: giverId, giftVia: via, origin: "gift" as const }
			: {}),
		ref: { id: ctx.gameEventId, type: "GameEvent" },
		server: await causeServer(ctx),
		...(sourceItemId ? { sourceItemId } : {}),
	};
}
