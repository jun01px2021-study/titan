// The TF2 items a player can withdraw for gems (titantf/titan#524): what the
// trade bot holds, each copy with its price. Two reads must agree on a copy:
// the bot's own report (what it can offer, under Steam's name) and its Steam
// backpack read by the server (what the item is). A copy without a price is
// not offered, and neither is one that another open order holds.
import type {
	ItemDeliveryState,
	WithdrawItem,
	WithdrawStock,
} from "@hype/contracts/item-withdrawals";
import { type ItemSpec, specKey } from "@hype/contracts/tf2-trading/item-spec";
import type {
	CatalogKind,
	DescribedItem,
} from "@hype/contracts/tf2-trading/items";
import { ExchangeOrderModel, TradeBotStockModel } from "@hype/db";

import { logEvent } from "../../lib/request-log";
import { loadItemPrices } from "../tf2/prices/item-prices";
import { presentSpec } from "../tf2/trading/items/present-item";
import { tradingDeps } from "../tf2/trading/live-deps";
import { HEARTBEAT_MAX_AGE_MS, type TradebotConfig } from "../tradebot/config";
import { sendingAllowed } from "../tradebot/payout-order";
import { SCRAP_PER_REFINED, WITHDRAW_GEMS_PER_REFINED } from "./constants";
import type { ClientSession } from "./types";

const REFINED_METAL = 5002;
/** Lower craft numbers sell for more than the price list says. */
const PLAIN_CRAFT_NUMBER = 100;

/** One copy the bot holds, priced. */
export interface StockCopy {
	assetId: string;
	gems: number;
	item: DescribedItem;
	key: string;
	kind: CatalogKind;
	/** Steam's market_hash_name of the copy; empty without a bot report. */
	marketName: string;
	scrap: number;
}

export interface BotItems {
	copies: StockCopy[];
	delivery: ItemDeliveryState;
	/** False when Steam did not answer: `copies` is empty and says nothing. */
	readable: boolean;
}

/** Gems for one copy: the trade value at the withdrawal rate, rounded up. */
export const withdrawPrice = (scrap: number): number =>
	Math.ceil((scrap * WITHDRAW_GEMS_PER_REFINED) / SCRAP_PER_REFINED);

/** The list price is the plain item's: painted and early copies are worth more. */
const isPlainCopy = ({ craftNumber, paint }: ItemSpec): boolean =>
	!paint && (craftNumber === undefined || craftNumber > PLAIN_CRAFT_NUMBER);

/** What a stock row is grouped by: the item without its craft number. */
const rowSpec = (spec: ItemSpec): ItemSpec =>
	presentSpec({ ...spec, craftNumber: undefined });

/** The names of the bot's last report by asset id; null when it is too old. */
async function reportedNames(now: Date): Promise<Map<string, string> | null> {
	const report = await TradeBotStockModel.findOne({
		_id: "bot",
		at: { $gt: new Date(now.getTime() - HEARTBEAT_MAX_AGE_MS) },
	}).lean<{ items: { assetId: string; name: string }[] }>();
	return report
		? new Map(report.items.map(({ assetId, name }) => [assetId, name]))
		: null;
}

/** Saves the bot's report of everything it can offer now. */
export async function recordBotStock(
	items: { assetId: string; name: string }[],
	now = new Date()
): Promise<void> {
	await TradeBotStockModel.updateOne(
		{ _id: "bot" },
		{ $set: { at: now, items } },
		{ upsert: true }
	);
}

async function pricedCopies(
	botSteamId: string,
	names: ReadonlyMap<string, string> | null
): Promise<StockCopy[]> {
	const deps = tradingDeps();
	const [backpack, catalog] = await Promise.all([
		deps.backpack(botSteamId),
		deps.catalog(),
	]);
	const owned = backpack.filter(
		(item) =>
			item.tradable &&
			isPlainCopy(item.spec) &&
			(names === null || names.has(item.assetId))
	);
	const priceOf = await loadItemPrices(owned.map((item) => item.spec));
	return owned.flatMap((item) => {
		const kind = catalog.item(item.spec.defindex)?.kind;
		const scrap = priceOf(item.spec)?.scrap;
		if (!(kind && scrap)) {
			return [];
		}
		const spec = rowSpec(item.spec);
		return [
			{
				assetId: item.assetId,
				gems: withdrawPrice(scrap),
				item: {
					classes: item.classes,
					iconUrl: item.iconUrl,
					name: item.name,
					spec,
				},
				key: specKey(spec),
				kind,
				marketName: names?.get(item.assetId) ?? "",
				scrap,
			},
		];
	});
}

/** Everything the bot holds that has a price, held copies included. */
export async function readBotItems(
	config: TradebotConfig,
	now = new Date()
): Promise<BotItems> {
	const [open, names] = await Promise.all([
		sendingAllowed(config, now),
		reportedNames(now),
	]);
	let delivery: ItemDeliveryState = "off";
	if (open) {
		delivery = names ? "open" : "offline";
	}
	if (!config.botSteamId) {
		return { copies: [], delivery: "off", readable: false };
	}
	try {
		return {
			copies: await pricedCopies(config.botSteamId, names),
			delivery,
			readable: true,
		};
	} catch (error) {
		logEvent("warn", { action: "exchange.item-stock.unreadable" }, error);
		return { copies: [], delivery, readable: false };
	}
}

/** Refined Metal the bot still owes to open metal withdrawals. */
async function owedRefined(session?: ClientSession): Promise<number> {
	const [row] = await ExchangeOrderModel.aggregate<{ scrap: number }>([
		{
			$match: {
				"items.assetId": { $exists: false },
				status: "pending",
				type: "Withdraw Gems",
			},
		},
		{ $group: { _id: null, scrap: { $sum: "$amount" } } },
	]).session(session ?? null);
	return Math.ceil((row?.scrap ?? 0) / SCRAP_PER_REFINED);
}

/**
 * The copies nobody else gets: not in an order that is open, being looked at
 * or already delivered, and enough Refined Metal left for the metal orders.
 */
export async function freeCopies(
	copies: StockCopy[],
	session?: ClientSession
): Promise<StockCopy[]> {
	if (copies.length === 0) {
		return [];
	}
	const taken = await ExchangeOrderModel.find(
		{
			"items.assetId": { $in: copies.map((copy) => copy.assetId) },
			status: { $in: ["pending", "failed", "delivered"] },
		},
		{ "items.assetId": 1 },
		session ? { session } : {}
	).lean<{ items: { assetId: string }[] }[]>();
	const held = new Set(
		taken.flatMap((order) => order.items.map((item) => item.assetId))
	);
	let owed = await owedRefined(session);
	return copies.filter((copy) => {
		if (held.has(copy.assetId)) {
			return false;
		}
		if (copy.item.spec.defindex === REFINED_METAL && owed > 0) {
			owed -= 1;
			return false;
		}
		return true;
	});
}

/** Copies of one key as one row, in the order they are held. */
export function stockRows(copies: readonly StockCopy[]): WithdrawItem[] {
	const rows = new Map<string, WithdrawItem>();
	for (const { gems, item, key, kind, scrap } of copies) {
		const row = rows.get(key);
		if (row) {
			row.available += 1;
		} else {
			rows.set(key, {
				available: 1,
				classes: item.classes,
				gems,
				iconUrl: item.iconUrl,
				key,
				kind,
				name: item.name,
				scrap,
				spec: item.spec,
			});
		}
	}
	return [...rows.values()];
}

/** GET /exchange/items: what can be withdrawn now, and whether it can. */
export async function withdrawStock(
	config: TradebotConfig,
	now = new Date()
): Promise<WithdrawStock> {
	const { copies, delivery, readable } = await readBotItems(config, now);
	return {
		delivery,
		items: stockRows(await freeCopies(copies)),
		maxRefined: config.payouts.maxRefined,
		readable,
	};
}
