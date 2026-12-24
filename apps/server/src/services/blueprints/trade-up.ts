// The trade-up recipes (#342): TRADE_UP_COUNT items of one rarity make one
// random item of the next. They are on the Blueprints page and go through the
// same craft (./craft.ts). The numbers are in @hype/contracts/item-upgrades.
//
// What comes out is an item the shop sells and buys back, so its worth is
// known: `average` is that worth, and the fee tops up what went in to it.
// Nothing kept out of drops comes out (../inventory/variants.ts), so no variant
// that a Chemistry Set or enchanting made.
import type { Blueprint } from "@hype/contracts/blueprints";
import {
	TRADE_UP_COUNT,
	TRADE_UP_STEPS,
	type TradeUpStep,
	tradeUpName,
} from "@hype/contracts/item-upgrades";
import { StoreItemModel } from "@hype/db";

import { isShopItem, type StoreItemLean } from "../commerce/items";
import { isSellable, type StoreItemLike } from "../inventory/catalog";
import { isUpgradeable } from "../inventory/upgrade-rules";
import { droppableFilter } from "../inventory/variants";
import { cached } from "../stats/cache";
import { craftItemDef } from "./item-def";

const TRADE_UP_TTL_MS = 5 * 60_000;

type PoolItem = StoreItemLean & StoreItemLike;

function recipeOf(
	step: TradeUpStep,
	items: PoolItem[]
): Omit<Blueprint, "number"> {
	const { from, id, to } = step;
	// The full price: a sale must not make the fee too low once it is over.
	const total = items.reduce((sum, { price }) => sum + (price ?? 0), 0);
	return {
		category: "upgrade",
		dailyLimit: null,
		description: `Turn ${TRADE_UP_COUNT} ${from} items into 1 random ${to} item. Every item in the list has the same chance. When your items are worth less than what you get on average, you pay the difference.`,
		id,
		inputs: [{ count: TRADE_UP_COUNT, id: "item", match: { quality: from } }],
		name: tradeUpName(step),
		output: {
			average: Math.ceil(total / items.length),
			entries: items.map((item) => {
				const { description: _long, ...def } = craftItemDef(item);
				return { item: def, weight: 1 };
			}),
			kind: "pool",
			quality: to,
		},
	};
}

async function readTradeUps(): Promise<Omit<Blueprint, "number">[]> {
	const items = await StoreItemModel.find({
		price: { $gt: 0 },
		quality: { $in: TRADE_UP_STEPS.map(({ to }) => to) },
		...droppableFilter(),
	})
		.sort({ _id: 1 })
		.lean<PoolItem[]>();
	const pool = items.filter(
		(item) => isShopItem(item) && isSellable(item) && isUpgradeable(item)
	);
	return TRADE_UP_STEPS.flatMap((step) => {
		const made = pool.filter(({ quality }) => quality === step.to);
		return made.length > 0 ? [recipeOf(step, made)] : [];
	});
}

/** Every trade-up that has something to give. */
export const tradeUps = (): Promise<Omit<Blueprint, "number">[]> =>
	cached("blueprints:trade-ups", TRADE_UP_TTL_MS, readTradeUps);
