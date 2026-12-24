// The rolls of floor loot that more than one kind shares (loot.ts,
// loot-containers.ts): a random item, a trading card, a gem pickup and the
// 20-minute play timer.
import { GamePlayerStateModel, StoreItemModel } from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";
import type { LootResult } from "@hype/game-contract";

import { SERIES_6_RANGE } from "../../inventory/card-series-6";
import { droppableFilter } from "../../inventory/variants";
import type { EventCtx } from "../core/registry";
import type { Reward } from "../core/rewards";
import { luckyPerCoin, serverBoostState } from "./boosts";
import { localTime } from "./clock";
import { gemsOfOneDrop } from "./playtime";

const EXCLUDED_FUNCTION_RE = /Gift|EXPPack|Fragment/u;

/** What one pickup gave, as the plugin is told. */
export type Granted = LootResult["granted"];

export const emptyGranted = (): Granted => ({
	cents: 0,
	gems: 0,
	items: [],
	luckycoins: 0,
	xp: 0,
});

/** Legacy `GetRandomItem`: 1/5 a priced item of a rolled rarity, else a consumable or trading card. Exported for tests. */
export async function rollRandomItem(ctx: Pick<EventCtx, "session">) {
	const base: Record<string, unknown> = {
		function: { $not: EXCLUDED_FUNCTION_RE },
		type: { $ne: "Display" },
		...droppableFilter(),
	};
	let filter: Record<string, unknown>;
	if (randomInt(1, 6) === 1) {
		const r = randomInt(1, 101);
		let quality = "Common";
		if (r === 100) {
			quality = "Legendary";
		} else if (r >= 85) {
			quality = "Epic";
		} else if (r >= 70) {
			quality = "Rare";
		} else if (r >= 45) {
			quality = "Uncommon";
		}
		filter = { ...base, price: { $gt: 0 }, quality };
	} else {
		filter = { ...base, type: { $in: ["Consumable", "Trading Card"] } };
	}
	const count = await StoreItemModel.countDocuments(filter, {
		session: ctx.session,
	});
	if (count === 0) {
		return null;
	}
	return await StoreItemModel.findOne(
		filter,
		{ name: 1, quality: 1 },
		{ session: ctx.session }
	)
		.sort({ _id: 1 })
		.skip(randomInt(0, count))
		.lean();
}

/** A gem on the floor: gems, or a lucky coin. */
export async function gemPickup(
	ctx: EventCtx,
	rewards: Reward[],
	granted: Granted
) {
	const local = localTime(ctx.occurredAt, ctx.server.region);
	// Legacy `Hook_GemTouch`: 50 % a full (boosted) gem drop, else one lucky coin.
	if (randomInt(0, 2) === 0) {
		const player = await GamePlayerStateModel.findOne(
			{ steamId: ctx.steamId },
			{ accrual: 1 },
			{ session: ctx.session }
		).lean<{ accrual?: { adsSeenAt?: number } }>();
		const gems = await gemsOfOneDrop(ctx, player?.accrual?.adsSeenAt);
		granted.gems = gems;
		rewards.push({ amount: gems, kind: "gems" });
	} else {
		granted.luckycoins = luckyPerCoin(local);
		rewards.push({ amount: granted.luckycoins, kind: "luckycoins" });
	}
}

/**
 * Odds of the 20-minute play timer: the legacy item roll (1/30, 1/20 on
 * weekends), and when it misses, a trading card roll of its own (1/15, 1/10
 * on weekends), about one card per 5 hours of play (#850).
 */
export const TIMER_ODDS = {
	card: { weekday: 15, weekend: 10 },
	item: { weekday: 30, weekend: 20 },
} as const;

export type TimerRoll = "item" | "card" | null;

/** One timer roll; `roll(min, max)` draws from [min, max). Exported for tests. */
export function timerRoll(weekend: boolean, roll = randomInt): TimerRoll {
	const day = weekend ? "weekend" : "weekday";
	if (roll(1, TIMER_ODDS.item[day] + 1) === 1) {
		return "item";
	}
	if (roll(1, TIMER_ODDS.card[day] + 1) === 1) {
		return "card";
	}
	return null;
}

/**
 * A random droppable trading card; with `range`, one whose legacy id is in it,
 * or any card when that set has none to drop. Exported for tests.
 */
export async function rollTradingCard(
	ctx: Pick<EventCtx, "session">,
	range?: readonly [number, number]
) {
	const any: Record<string, unknown> = {
		type: "Trading Card",
		...droppableFilter(),
	};
	let filter = any;
	let count = 0;
	if (range) {
		const inSet = { ...any, legacyId: { $gte: range[0], $lte: range[1] } };
		count = await StoreItemModel.countDocuments(inSet, {
			session: ctx.session,
		});
		if (count > 0) {
			filter = inSet;
		}
	}
	if (count === 0) {
		count = await StoreItemModel.countDocuments(any, {
			session: ctx.session,
		});
	}
	if (count === 0) {
		return null;
	}
	return await StoreItemModel.findOne(
		filter,
		{ name: 1, quality: 1 },
		{ session: ctx.session }
	)
		.sort({ _id: 1 })
		.skip(randomInt(0, count))
		.lean();
}

/**
 * The play timer's card: on an MvM server (an `mvm_` map or the `mvm` tag, as
 * the boosts read it) half of them are Series 6: Machine Attacks (#247), the rest
 * any card. `coin(0, 2)` is the fair flip. Exported for tests.
 */
export async function rollTimerCard(
	ctx: Pick<EventCtx, "occurredAt" | "server" | "session">,
	coin = randomInt
) {
	const { isMvM } = await serverBoostState(ctx.server, ctx.occurredAt);
	return await rollTradingCard(
		ctx,
		isMvM && coin(0, 2) === 0 ? SERIES_6_RANGE : undefined
	);
}

/** Adds a rolled item to what the pickup gives; without one, why it gives nothing. */
export function giveItem(
	item: { _id: unknown; name: string; quality?: string | null } | null,
	rewards: Reward[],
	granted: Granted
): string | undefined {
	if (!item) {
		return "NO_ITEM";
	}
	rewards.push({ itemRef: String(item._id), kind: "item", qty: 1 });
	granted.items.push({
		itemId: String(item._id),
		name: item.name,
		quality: item.quality ?? "Common",
	});
}
