// TEST ONLY: a trade bot with items to withdraw: its backpack, its report, and
// the prices of what it holds. Import it only after the file has set
// `DATABASE_URL`, like the services.
import type { ItemSpec } from "@hype/contracts/tf2-trading/item-spec";
import type { OwnedItem } from "@hype/contracts/tf2-trading/items";
import { StockModel, Tf2ItemPriceModel, TradeBotStockModel } from "@hype/db";

import { clearCache } from "../../stats/cache";
import { priceTarget } from "../../tf2/prices/price-query";
import { setTradingDeps } from "../../tf2/trading/live-deps";
import { createTestBoard } from "../../tf2/trading/testing/board";
import {
	type TradebotConfig,
	tradebotConfigFromEnv,
} from "../../tradebot/config";
import { recordBotStock } from "../item-stock";

export const BOT_STEAM_ID = "76561198000000001";

/** A server whose bot delivers. */
export const botConfig: TradebotConfig = {
	...tradebotConfigFromEnv({}),
	botSteamId: BOT_STEAM_ID,
	enabled: true,
	payouts: { dailyRefined: 200, enabled: true, maxRefined: 50 },
};

const board = createTestBoard();

/** A key is worth 380 scrap: 169 cents against 4 for one refined. */
export async function openBotStock(): Promise<void> {
	setTradingDeps(board.deps);
	clearCache("tf2:key-scrap");
	await Promise.all([
		StockModel.deleteMany({}),
		Tf2ItemPriceModel.deleteMany({}),
		TradeBotStockModel.deleteMany({}),
	]);
	await StockModel.create([
		{ priceCents: 4, quantity: 1000, type: "refined" },
		{ priceCents: 169, quantity: 10, type: "key" },
	]);
}

export const closeBotStock = () => setTradingDeps(null);

/** What the bot holds; it reports all of it unless `reported` says less. */
export async function botHolds(
	items: readonly OwnedItem[],
	reported: readonly OwnedItem[] = items,
	at = new Date()
): Promise<void> {
	board.setBackpack(BOT_STEAM_ID, items);
	await recordBotStock(
		reported.map(({ assetId, name }) => ({ assetId, name })),
		at
	);
}

/** Sets what an item sells for, read `ageMs` ago. */
export async function setPrice(
	spec: ItemSpec,
	scrap: number,
	ageMs = 0
): Promise<void> {
	const target = priceTarget(await board.deps.catalog(), spec);
	if (!target) {
		throw new Error("setPrice: this item has no single price");
	}
	const later = new Date(Date.now() + 86_400_000);
	await Tf2ItemPriceModel.updateOne(
		{ key: target.key },
		{
			$set: {
				expiresAt: later,
				fetchedAt: new Date(Date.now() - ageMs),
				listings: 9,
				nextFetchAt: later,
				priority: 0,
				scrap,
				spec: target.spec,
			},
		},
		{ upsert: true }
	);
}
