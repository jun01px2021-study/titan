// Which links an item gets in its popover and its window (#1619): only places
// that have the item, each opening the item itself, never the page you are on.
import { catalogHref } from "@hype/contracts/item-catalog";
import { formatSerial } from "@hype/contracts/item-history-limits";
import type { ItemPlaces } from "@hype/contracts/item-places";
import {
	BookOpenIcon,
	HistoryIcon,
	LibraryBigIcon,
	type LucideIcon,
	PackageIcon,
	ShoppingBagIcon,
	StoreIcon,
} from "lucide-react";

import { formatCredits, formatNumber } from "@/lib/format";
import { itemHref } from "../history/item-href";

export interface PlaceTile {
	/** Next to the icon: how many, the price ("$5 credits"), the serial. */
	detail?: string;
	href: string;
	icon: LucideIcon;
	label: string;
	/** The link in full, for the tooltip and screen readers. */
	name: string;
}

export interface PlacedItem {
	itemId: string | null | undefined;
	name: string;
	serial: number | null | undefined;
}

/** The links known before the server answers: they never move. */
function sureTiles({ itemId, name, serial }: PlacedItem): PlaceTile[] {
	const tiles: PlaceTile[] = [];
	if (itemId) {
		tiles.push({
			href: catalogHref({ id: itemId, name }),
			icon: LibraryBigIcon,
			label: "Catalog",
			name: "Open in the Item Catalog",
		});
	}
	if (serial) {
		tiles.push({
			detail: formatSerial(serial),
			href: itemHref(serial),
			icon: HistoryIcon,
			label: "History",
			name: `Item history of ${formatSerial(serial)}`,
		});
	}
	return tiles;
}

function shopTile(href: string): PlaceTile {
	const gifts = href.startsWith("/gifts");
	return {
		href,
		icon: ShoppingBagIcon,
		label: gifts ? "Gift shop" : "Shop",
		name: gifts ? "Open in the gift shop" : "Open in the shop",
	};
}

function marketTile(
	itemId: string,
	lowest: number | null | undefined
): PlaceTile {
	const price = lowest ? formatCredits(lowest, { unit: true }) : undefined;
	return {
		detail: price,
		href: `/market/${itemId}`,
		icon: StoreIcon,
		label: "Market",
		name: price
			? `Find in the market, from ${price}`
			: "Find in the market, none listed now",
	};
}

/** The links the server's answer adds. */
function foundTiles(places: ItemPlaces): PlaceTile[] {
	const { book, itemId, market, owned, shop } = places;
	const tiles: PlaceTile[] = [];
	if (owned > 0) {
		tiles.push({
			detail: `x${formatNumber(owned)}`,
			href: `/inventory?item=${itemId}`,
			icon: PackageIcon,
			label: "Inventory",
			name: `Open in your inventory, you own ${formatNumber(owned)}`,
		});
	}
	if (shop) {
		tiles.push(shopTile(shop));
	}
	if (market) {
		tiles.push(marketTile(itemId, market.lowest));
	}
	// A copy that can go in the book has "Add to book" in this place.
	if (book && !book.copyId) {
		tiles.push({
			href: `/collection?item=${itemId}`,
			icon: BookOpenIcon,
			label: "Book",
			name: "Open in your collection book",
		});
	}
	return tiles;
}

const pathOf = (href: string) => href.split("?")[0];

/** Every link the item gets on the page at `here`, in a fixed order. */
export const placeTiles = (
	item: PlacedItem,
	places: ItemPlaces | undefined,
	here: string | null
): PlaceTile[] =>
	[...sureTiles(item), ...(places ? foundTiles(places) : [])].filter(
		({ href }) => pathOf(href) !== here
	);

/**
 * How wide a tile is, of the six columns that two rows share, so no row ends
 * in an empty place: four tiles are two and two, five are three and two.
 */
export function tileSpan(index: number, count: number): string {
	if (count === 1) {
		return "col-span-6";
	}
	const half = count === 2 || count === 4 || (count === 5 && index > 2);
	return half ? "col-span-3" : "col-span-2";
}
