"use client";

import type { SupplyOffer, SupplyPage } from "@hype/contracts/supply";
import Link from "next/link";
import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { ItemThumb } from "@/components/items/item-thumb";
import { ItemHover } from "@/components/items/preview/item-hover";
import { fromBasic } from "@/components/items/preview/preview-from";
import { useSupplyPage } from "@/components/supply/hooks";
import { TimeLeft } from "@/components/supply/time-left";
import { formatNumber } from "@/lib/format";
import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";

import {
	WidgetCard,
	WidgetEmpty,
	WidgetLink,
	WidgetLoading,
} from "../widget-card";

const endsAtMs = (offer: SupplyOffer): number =>
	offer.endsAt ? Date.parse(offer.endsAt) : Number.POSITIVE_INFINITY;

/** Today's daily drop first, then the daily deals, then staff offers (#939). */
const ROTATION_RANK = { deal: 1, drop: 0 } as const;
const rotationRank = (offer: SupplyOffer): number =>
	offer.rotation ? ROTATION_RANK[offer.rotation] : 2;

/**
 * The offers on sale now, at most `limit`: today's daily drop, then the daily
 * deals, then exclusive offers (only sold here, the "rare" ones), then the
 * soonest ending; offers without an end come last, in the store's own order.
 */
export function todaysDeals(offers: SupplyOffer[], limit = 3): SupplyOffer[] {
	return offers
		.filter((offer) => offer.state === "live")
		.sort(
			(a, b) =>
				rotationRank(a) - rotationRank(b) ||
				Number(b.exclusive) - Number(a.exclusive) ||
				endsAtMs(a) - endsAtMs(b) ||
				a.sort - b.sort
		)
		.slice(0, limit);
}

function DealRow({
	offer,
	serverNow,
	onExpire,
}: {
	offer: SupplyOffer;
	serverNow: string;
	onExpire: () => void;
}) {
	const [main] = offer.items;
	const preview = main ? fromBasic(main) : null;
	const content = (
		<span className="flex min-w-0 flex-1 items-center gap-3">
			<ItemThumb
				image={main?.image}
				preview={false}
				quality={main?.quality}
				size={40}
			/>
			<DealText offer={offer} onExpire={onExpire} serverNow={serverNow} />
		</span>
	);
	return (
		<li>
			<Link
				className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-background/70"
				href="/supply"
			>
				{/* The offer's item opens its preview card, as on the store page. */}
				{preview === null ? (
					content
				) : (
					<ItemHover item={preview} render={content} />
				)}
			</Link>
		</li>
	);
}

/** The offer's title, price, stock and time left. */
function DealText({
	offer,
	serverNow,
	onExpire,
}: {
	offer: SupplyOffer;
	serverNow: string;
	onExpire: () => void;
}) {
	return (
		<span className="min-w-0 flex-1">
			<span className="flex items-center gap-1.5">
				{offer.exclusive ? (
					<span
						className="shrink-0 rounded-full bg-brand px-1.5 py-px font-semibold text-[10px] text-brand-foreground uppercase"
						title="Only sold here"
					>
						Rare
					</span>
				) : null}
				<span className="truncate font-semibold text-sm">{offer.title}</span>
			</span>
			<span className="block truncate text-muted-foreground text-xs tabular-nums">
				{offer.compareAtPrice ? (
					<s className="mr-1">
						<CurrencyAmount
							amount={offer.compareAtPrice}
							className="line-through"
							currency={offer.currency}
						/>
					</s>
				) : null}
				<CurrencyAmount amount={offer.price} currency={offer.currency} />
				{offer.stock
					? ` · ${formatNumber(offer.stock.remaining)} of ${formatNumber(offer.stock.total)} left`
					: null}
				{offer.endsAt ? (
					<>
						{" · ends in "}
						<TimeLeft
							doneLabel="a moment"
							onDone={onExpire}
							serverNow={serverNow}
							to={offer.endsAt}
						/>
					</>
				) : null}
			</span>
		</span>
	);
}

/**
 * Supply Store today: the deals on sale now from `GET /api/commerce/supply`
 * (SupplyPage), through the store's own `useSupplyPage` hook and
 * `SUPPLY_PAGE_KEY`, so the store page and this widget share one cache.
 * Countdowns run on the server's clock (`now`) and refetch when one ends.
 */
export function SupplyWidget() {
	const { data: page, isError, refetch } = useSupplyPage();
	// Typed as always there (the hook's `initialData` overload), but nothing
	// is there until the first read answers.
	const data = page as SupplyPage | undefined;
	const deals = data ? todaysDeals(data.offers) : [];
	let body: ReactNode;
	if (!(data || isError)) {
		body = <WidgetLoading rows={3} />;
	} else if (!data || deals.length === 0) {
		body = <WidgetEmpty>No deals in the Supply Store right now.</WidgetEmpty>;
	} else {
		body = (
			<ul>
				{deals.map((offer) => (
					<DealRow
						key={offer.id}
						offer={offer}
						onExpire={() => refetch()}
						serverNow={data.now}
					/>
				))}
			</ul>
		);
	}
	return (
		<WidgetCard
			action={<WidgetLink href="/supply">Store</WidgetLink>}
			title={HOME_WIDGET_TITLES.supply}
		>
			{body}
		</WidgetCard>
	);
}
