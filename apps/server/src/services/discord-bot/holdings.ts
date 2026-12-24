// What /inventory and /wallet show: the asker's own items and balances, the
// same numbers as the inventory page and the wallet strip. Only ever the
// asker's own: the routes take the Discord id from the bot's header.

import { walletsOverview } from "../commerce/ledger";
import { netWorth } from "../game/economy/reads";
import { itemImageUrl } from "../inventory/catalog";
import { copyDetail, copyName } from "../inventory/copy-words";
import { inventoryCopies, withCopy } from "../inventory/item-copies";
import { inventorySummary, listInventory } from "../inventory/queries";
import { findAsker } from "./asker";
import type { InventoryView, WalletView } from "./holdings-schemas";

const TOP = 5;
/** INVENTORY_ORDERS: Highest Price First. */
const PRICE_DESC = 5;

type Rows = Awaited<ReturnType<typeof listInventory>>["items"];

/**
 * The most valuable items; the only copy of one says what it has (#1621), and
 * a stack of Unusual copies has its effect (#1724).
 */
async function topItems(rows: Rows, userId: string) {
	const alone = rows.filter(({ count }) => count === 1).map(({ id }) => id);
	const copies = await inventoryCopies(alone, userId);
	return rows.map((row) => {
		const shown = withCopy(
			{
				image: row.image,
				name: row.name,
				quality: row.quality,
				type: row.type,
			},
			copies.get(row.id) ?? { shiny: row.shiny, unusual: row.unusual }
		);
		return {
			count: row.count,
			detail: copyDetail(shown),
			image: itemImageUrl(shown.image) || null,
			name: copyName(shown),
			price: row.price,
			quality: shown.quality,
		};
	});
}

export async function inventoryView(discordId: string): Promise<InventoryView> {
	const asker = await findAsker(discordId);
	if (!asker) {
		return { status: "not_linked" };
	}
	const [summary, page, worth] = await Promise.all([
		inventorySummary(asker.userId),
		listInventory(asker.userId, {
			limit: TOP,
			mode: "group",
			order: PRICE_DESC,
			page: 1,
		}),
		netWorth(asker.steamId),
	]);
	return {
		held: summary.held,
		status: "ok",
		steamId: asker.steamId,
		top: await topItems(page.items, asker.userId),
		total: summary.total,
		valueCents: worth?.itemsCents ?? 0,
	};
}

export async function walletView(discordId: string): Promise<WalletView> {
	const asker = await findAsker(discordId);
	if (!asker) {
		return { status: "not_linked" };
	}
	const { wallets } = await walletsOverview(asker.userId);
	return {
		status: "ok",
		wallets: wallets.map(({ balance, change24h, currency }) => ({
			balance,
			change24h,
			currency,
		})),
	};
}
