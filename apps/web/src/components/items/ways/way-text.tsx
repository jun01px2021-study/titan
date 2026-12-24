// One way to get an item (#1622) as a line of text: its name (the link to its
// page), what else to know, the chance and the price. The item's catalog page,
// its drawer on a phone and the item popover all draw it with these.
import {
	type CatalogSource,
	type CatalogWayState,
	catalogChanceText,
} from "@hype/contracts/item-catalog";
import type { CatalogWay } from "@hype/contracts/item-catalog-schemas";
import {
	AwardIcon,
	BoxIcon,
	CalendarDaysIcon,
	ClipboardListIcon,
	CrownIcon,
	DicesIcon,
	FlagIcon,
	FlaskConicalIcon,
	GiftIcon,
	type LucideIcon,
	PaintbrushIcon,
	ShieldIcon,
	ShoppingBagIcon,
	StoreIcon,
	TicketIcon,
	TruckIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { CurrencyAmount } from "@/components/core/currency-amount";

export const SOURCE_ICON: Readonly<Record<CatalogSource, LucideIcon>> = {
	battlePass: TicketIcon,
	campaign: FlagIcon,
	chest: BoxIcon,
	contract: ClipboardListIcon,
	craft: FlaskConicalIcon,
	drop: DicesIcon,
	event: CalendarDaysIcon,
	giftShop: GiftIcon,
	market: StoreIcon,
	reward: AwardIcon,
	shop: ShoppingBagIcon,
	staff: ShieldIcon,
	supply: TruckIcon,
	title: CrownIcon,
	workshop: PaintbrushIcon,
};

/** What to say when no way is known at all. */
export const NO_WAY_TEXT =
	"No known source. No shop, drop or reward on titan.tf gives this item.";

/** "x2, 1.5% chance": what else to know about a way, or "". */
export function wayNote({ chance, detail }: CatalogWay): string {
	const odds = chance === null ? "" : `${catalogChanceText(chance)} chance`;
	return [detail, odds].filter(Boolean).join(", ");
}

export const wayKey = (way: CatalogWay): string =>
	`${way.state}-${way.source}-${way.label}`;

export interface WayGroup {
	/** Ways in the groups before this one. */
	start: number;
	state: CatalogWayState;
	ways: CatalogWay[];
}

/** The ways by state, in the server's order, without the empty groups. */
export function groupWays(ways: readonly CatalogWay[]): WayGroup[] {
	const groups: WayGroup[] = [];
	let start = 0;
	for (const state of ["now", "past", "info"] as const) {
		const own = ways.filter((way) => way.state === state);
		if (own.length > 0) {
			groups.push({ start, state, ways: own });
			start += own.length;
		}
	}
	return groups;
}

/** The way's name, opening its page in the same tab when it has one. */
export function WayName({
	className,
	onLeave,
	way,
}: {
	className: string;
	/** Closes what the link is in (the popover). */
	onLeave?: () => void;
	way: CatalogWay;
}) {
	if (!way.href) {
		return <span>{way.label}</span>;
	}
	return (
		<Link
			className={className}
			href={way.href as Route}
			onClick={onLeave}
			prefetch={false}
		>
			{way.label}
		</Link>
	);
}

/** What it costs there; the market's is its lowest price. */
export function WayPrice({ way }: { way: CatalogWay }) {
	if (!way.price) {
		return null;
	}
	const { amount, currency } = way.price;
	return (
		<span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
			{way.source === "market" ? "from" : null}
			<CurrencyAmount amount={amount} currency={currency} />
		</span>
	);
}
