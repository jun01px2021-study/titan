"use client";

import type { BrowsePage } from "@hype/contracts/market-browse";
import {
	type InfiniteData,
	keepPreviousData,
	type UseInfiniteQueryResult,
	useInfiniteQuery,
} from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { FiltersButton } from "@/components/site/filters-button";
import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { RememberedReset } from "@/components/site/remembered-list";
import { scrollBehavior } from "@/lib/a11y";
import { countLabel } from "@/lib/format";

import { MARKET_KEY } from "../use-market-action";
import {
	activeFilterCount,
	browseApiQuery,
	type MarketFilters,
	marketFiltersQuery,
} from "./filters";
import { fetchBrowse } from "./market-api";
import { FilterControls, SortSelect } from "./market-filters";
import { GridBody } from "./market-grid-parts";
import { PhoneBar } from "./phone-bar";

/* The phone's filter sheet is a chunk of its own, loaded on first open. */
const FilterSheet = dynamic(
	() => import("./filter-sheet").then((m) => m.FilterSheet),
	{ ssr: false }
);

/** "128 items", or 'for "hat"' behind it while a search is on. */
function resultWords(total: number, q: string): string {
	const count = countLabel(total, "item");
	return q ? `${count} for "${q}"` : count;
}

/**
 * The grid of the market: one card per item with active listings, with the
 * filters and the sort above it. Everything is asked from
 * GET /api/market/browse; nothing is filtered in the browser. On a phone the
 * filters open in a sheet from the bar that stays on screen, next to
 * `phoneAction` (the Sell button).
 */
export function MarketGrid({
	filters,
	initialFilters,
	initialPage,
	signedIn,
	onChange,
	onClear,
	onSell,
	phoneAction,
}: {
	filters: MarketFilters;
	/** The filters `initialPage` was fetched for on the server. */
	initialFilters: MarketFilters;
	initialPage?: BrowsePage;
	signedIn: boolean;
	onChange: (patch: Partial<MarketFilters>) => void;
	onClear: () => void;
	onSell: () => void;
	phoneAction: ReactNode;
}) {
	const [sheetOpen, setSheetOpen] = useState(false);
	const sheetMounted = useOpenedOnce(sheetOpen);
	const top = useRef<HTMLElement>(null);
	const query = browseApiQuery(filters, { signedIn });
	const seeded =
		JSON.stringify(query) ===
		JSON.stringify(browseApiQuery(initialFilters, { signedIn }));
	// Endless scroll (#873): `filters.page` is where the list starts (1 unless
	// an old numbered link or the no-script "Load more" asked for a later
	// one); the pages after it load as the end of the grid nears the screen.
	const list = useInfiniteQuery({
		getNextPageParam: nextPageParam,
		initialData:
			seeded && initialPage
				? { pageParams: [filters.page], pages: [initialPage] }
				: undefined,
		initialPageParam: filters.page,
		placeholderData: keepPreviousData,
		queryFn: ({ pageParam }) =>
			fetchBrowse({ ...query, page: Number(pageParam) }),
		queryKey: [...MARKET_KEY, "browse", "list", query],
		// `initialData` is optional: the result can still be pending.
	}) as UseInfiniteQueryResult<InfiniteData<BrowsePage>>;
	const { error, isPending, isPlaceholderData, refetch } = list;
	const pages = list.data?.pages;
	const first = pages?.[0];
	const data: BrowsePage | undefined = first
		? { ...first, items: uniqueItems(pages, (group) => group.item.id) }
		: undefined;
	const pathname = usePathname();
	const nextHref = `${pathname}?${marketFiltersQuery({
		...filters,
		page: (pages?.at(-1)?.page ?? filters.page) + 1,
	})}`;

	// A filter change starts again at page 1.
	const change = (patch: Partial<MarketFilters>) =>
		onChange({ page: 1, ...patch });
	const toPage = (page: number) => {
		onChange({ page });
		top.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
	};
	const active = activeFilterCount(filters);
	const controls = {
		facets: data?.facets,
		filters,
		onChange: change,
		signedIn,
	};
	const total = data?.total;

	return (
		<section aria-label="Items for sale" className="scroll-mt-16" ref={top}>
			<PhoneBar action={phoneAction}>
				<FiltersButton active={active} onClick={() => setSheetOpen(true)} />
				<div className="min-w-0 flex-1">
					<SortSelect
						onChange={(sort) => change({ sort })}
						sort={filters.sort}
					/>
				</div>
			</PhoneBar>
			<div className="hidden rounded-2xl bg-card p-3 md:block">
				<FilterControls {...controls} />
			</div>
			<div className="flex min-h-10 flex-wrap items-center justify-between gap-2 py-3">
				<p className="text-muted-foreground text-sm" role="status">
					{isPending ? "Loading the market" : null}
					{total === undefined ? null : resultWords(total, filters.q)}
				</p>
				<div className="flex items-center gap-2">
					<RememberedReset />
					<div className="hidden w-48 md:block">
						<SortSelect
							onChange={(sort) => change({ sort })}
							sort={filters.sort}
						/>
					</div>
				</div>
			</div>
			<GridBody
				data={data}
				error={error}
				filters={filters}
				loading={isPending}
				onClear={onClear}
				onPage={toPage}
				onRetry={() => refetch()}
				onSell={onSell}
				signedIn={signedIn}
				stale={isPlaceholderData}
			/>
			{data && data.items.length > 0 ? (
				<InfiniteEnd
					count={data.items.length}
					nextHref={nextHref}
					noun="items"
					query={list}
					skeletonClassName="h-48 rounded-2xl"
				/>
			) : null}
			{sheetMounted ? (
				<FilterSheet
					controls={controls}
					onClear={onClear}
					onOpenChange={setSheetOpen}
					open={sheetOpen}
					total={total}
				/>
			) : null}
		</section>
	);
}
