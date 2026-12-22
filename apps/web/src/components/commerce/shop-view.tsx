"use client";

import type { DailySales } from "@hype/contracts/daily-sales";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import {
	type InfiniteData,
	keepPreviousData,
	type UseInfiniteQueryResult,
	useInfiniteQuery,
} from "@tanstack/react-query";
import { SearchIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { PhoneFilters } from "@/components/site/phone-filters";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

import { useShopFavourites } from "./favourites";
import { ShopChips, shopSummary } from "./shop-chips";
import {
	DEFAULT_SHOP_FILTERS,
	impliedCategory,
	listsCatalogue,
	lookItemId,
	PLUS_KIND,
	SHOP_ORDERS,
	type ShopFilters,
	SITE_LOOK_CATEGORY,
	shopFiltersQuery,
	shopItemsQuery,
} from "./shop-filters";
import { CartButton, ShopGrid } from "./shop-grid";
import {
	pickSiteShopGroup,
	SITE_PERK_ITEMS,
	SITE_SHOP_ITEMS,
	searchSiteShop,
} from "./site-shop";
import { DealsShelf } from "./todays-deals";
import type { Paged, ShopItem } from "./types";

// The item dialog is a chunk of its own, mounted at the first inspect.
const ItemDialog = dynamic(
	() => import("./item-dialog").then((m) => m.ItemDialog),
	{ ssr: false }
);
// The Site Look category's kind chips, and the Titan+ perks listed with it:
// chunks of their own, loaded there or by a search that finds a perk.
const SiteKindChips = dynamic(() =>
	import("./site-shop-shelf").then((m) => m.SiteKindChips)
);
const SiteShopShelf = dynamic(
	() => import("./site-shop-shelf").then((m) => m.SiteShopShelf),
	{ ssr: false }
);
const SiteShopDialog = dynamic(
	() => import("./site-shop-dialog").then((m) => m.SiteShopDialog),
	{ ssr: false }
);
const LEADING_QUESTION = /^\?/;

/**
 * Settles the search box 400 ms after the last key: back to page 1, and a
 * first search with no category chosen picks the category it implies.
 */
function useSettledSearch({
	search,
	debounced,
	categoryChosen,
	setCategory,
	setDebounced,
	setPage,
}: {
	search: string;
	debounced: string;
	categoryChosen: { current: boolean };
	setCategory: (category: string) => void;
	setDebounced: (search: string) => void;
	setPage: (page: number) => void;
}) {
	useEffect(() => {
		const next = search.trim();
		if (next === debounced) {
			return;
		}
		const t = setTimeout(() => {
			if (next && !debounced && !categoryChosen.current) {
				setCategory(impliedCategory(next));
			}
			setDebounced(next);
			setPage(1);
		}, 400);
		return () => clearTimeout(t);
	}, [search, debounced, categoryChosen, setCategory, setDebounced, setPage]);
}

/**
 * Keeps the URL in sync so filtered views can be shared and survive Back.
 * The history API, not router.replace: the shop query already fetches the
 * page, and a router navigation would re-run the server page and its
 * catalogue fetch on every filter change (profile-tabs.tsx does the same).
 */
function useShopUrl({
	kind,
	look,
	...filters
}: Omit<ShopFilters, "search"> & {
	debounced: string;
	kind: string | null;
	look: string | null;
}) {
	const pathname = usePathname();
	const { category, debounced, order, page } = filters;
	useEffect(() => {
		const qs = shopFiltersQuery(
			{ category, order, page, search: debounced },
			look,
			kind
		);
		if (qs === window.location.search.replace(LEADING_QUESTION, "")) {
			return;
		}
		window.history.replaceState(
			window.history.state,
			"",
			`${pathname}${qs ? `?${qs}` : ""}`
		);
	}, [category, debounced, kind, look, order, page, pathname]);
}

/** Whether two sets of shop filters ask for the same catalogue page. */
function sameFilters(a: ShopFilters, b: ShopFilters) {
	return (
		a.category === b.category &&
		a.search === b.search &&
		a.order === b.order &&
		a.page === b.page
	);
}

/**
 * The Titan+ perks to show: those of the Site Look category (its Titan+
 * chip, or the end of the whole list), and the ones a search in "Any" finds.
 */
function shownPerks({
	category,
	ended,
	kind,
	search,
}: {
	category: string;
	/** The catalogue's own list is all shown. */
	ended: boolean;
	kind: string | null;
	search: string;
}) {
	const listed =
		category === SITE_LOOK_CATEGORY &&
		(kind === PLUS_KIND || (kind === null && ended));
	if (listed || (search && category === "Any")) {
		return searchSiteShop(search, SITE_PERK_ITEMS);
	}
	return [];
}

/**
 * Endless scroll (#873): `page` is where the list starts (1 unless an old
 * numbered link or the no-script "Load more" asked for a later one); the
 * pages after it load as the list end nears the screen.
 */
function useShopList({
	category,
	initialData,
	kind,
	order,
	page,
	search,
}: {
	category: string;
	initialData: Paged<ShopItem> | undefined;
	/** The kind of Site Look shown, null for all. */
	kind: string | null;
	order: ShopFilters["order"];
	page: number;
	search: string;
}) {
	const list = useInfiniteQuery({
		enabled: listsCatalogue({ category }, kind),
		getNextPageParam: nextPageParam,
		initialData: initialData
			? { pageParams: [page], pages: [initialData] }
			: undefined,
		initialPageParam: page,
		placeholderData: keepPreviousData,
		queryFn: ({ pageParam }) =>
			api.get<Paged<ShopItem>>(
				"/api/commerce/shop/items",
				shopItemsQuery(
					{ category, order, page: Number(pageParam), search },
					kind
				)
			),
		queryKey: ["commerce", "shop", "list", category, kind, search, order, page],
		// `initialData` is optional: the result can still be pending.
	}) as UseInfiniteQueryResult<InfiniteData<Paged<ShopItem>>>;
	const pages = list.data?.pages;
	const data = pages
		? {
				items: uniqueItems(pages, (item) => item.id),
				total: pages[0]?.total ?? 0,
			}
		: undefined;
	return {
		data,
		lastPage: pages?.at(-1)?.page ?? page,
		list,
	};
}

/** The Titan+ perks that fit the view; nothing when none does. */
function PerkShelf(props: ComponentProps<typeof SiteShopShelf>) {
	return props.items.length === 0 ? null : <SiteShopShelf {...props} />;
}

/** The item or perk the player opened, from the grid or the URL. */
function ShopDialogs({
	inspect,
	look,
	onInspect,
	onLook,
}: {
	inspect: string | null;
	look: string | null;
	onInspect: (id: string | null) => void;
	onLook: (look: string | null) => void;
}) {
	// A look sold for credits is a shop item; a Titan+ perk has its own dialog.
	const lookedItem = lookItemId(look);
	const perk = lookedItem === null ? look : null;
	const perkOpened = useOpenedOnce(perk !== null);
	const inspected = useOpenedOnce(inspect !== null || lookedItem !== null);
	return (
		<>
			{inspected ? (
				<ItemDialog
					itemId={inspect ?? lookedItem}
					onOpenChange={(open) => {
						if (!open) {
							onInspect(null);
							onLook(null);
						}
					}}
					onSelect={onInspect}
				/>
			) : null}
			{perkOpened ? (
				<SiteShopDialog itemRef={perk} onClose={() => onLook(null)} />
			) : null}
		</>
	);
}

/** shop.php + load_shop_items.php + load_categories.php. */
export function ShopView({
	initialFilters = DEFAULT_SHOP_FILTERS,
	initialData,
	initialDeals,
	initialItem = null,
	initialKind = null,
	initialLook = null,
}: {
	/** Today's deals, for the first HTML. */
	initialDeals?: DailySales;
	initialFilters?: ShopFilters;
	/** The item a shared link opens (`?item=`, #1429). */
	initialItem?: string | null;
	/** The kind of Site Look the URL opens (`?kind=hat`). */
	initialKind?: string | null;
	/** The site look item the URL opens (`?look=flair:hat-party`). */
	initialLook?: string | null;
	/**
	 * Catalogue page for `initialFilters`, fetched by the server page: the
	 * grid (and the LCP image) is in the first HTML instead of waiting for
	 * hydration and a browser request.
	 */
	initialData?: Paged<ShopItem>;
}) {
	const { data: me } = useMe();
	const pathname = usePathname();
	const [category, setCategory] = useState(initialFilters.category);
	// A category the player chose (in the URL or a chip) stays when they
	// search; otherwise a search looks through every category.
	const categoryChosen = useRef(
		initialFilters.category !== DEFAULT_SHOP_FILTERS.category
	);
	const [search, setSearch] = useState(initialFilters.search);
	const [debounced, setDebounced] = useState(initialFilters.search);
	const [order, setOrder] = useState(initialFilters.order);
	const [page, setPage] = useState(initialFilters.page);
	const [inspect, setInspect] = useState(initialItem);
	const [look, setLook] = useState(initialLook);
	const [kind, setKind] = useState(initialKind);
	const [favouritesOnly, setFavouritesOnly] = useState(false);
	const favourites = useShopFavourites();

	useSettledSearch({
		categoryChosen,
		debounced,
		search,
		setCategory,
		setDebounced,
		setPage,
	});
	useShopUrl({ category, debounced, kind, look, order, page });

	// The kind chips (#933), in the Site Look category only.
	const siteLooks = category === SITE_LOOK_CATEGORY && !favouritesOnly;
	const shownKind = category === SITE_LOOK_CATEGORY ? kind : null;
	const { group, groups } = pickSiteShopGroup(
		SITE_SHOP_ITEMS,
		shownKind,
		siteLooks
	);
	const isInitialView =
		shownKind === initialKind &&
		sameFilters(initialFilters, {
			category,
			order,
			page,
			search: debounced,
		});
	const { data, lastPage, list } = useShopList({
		category,
		initialData: isInitialView ? initialData : undefined,
		kind: shownKind,
		order,
		page,
		search: debounced,
	});

	const perks = favouritesOnly
		? []
		: shownPerks({
				category,
				ended: Boolean(data) && !list.hasNextPage,
				kind: shownKind,
				search: debounced,
			});
	// The Titan+ chip: perks only, which are not in the catalogue.
	const perksOnly = siteLooks && shownKind === PLUS_KIND;

	const shownState = favouritesOnly
		? {
				data: favourites.data?.items,
				error: favourites.error,
				loading: favourites.isPending,
				retry: () => favourites.refetch(),
			}
		: {
				data: data?.items,
				error: list.error,
				loading: list.isPending,
				retry: () => list.refetch(),
			};

	const chipProps = {
		category,
		favouriteCount: favourites.data?.itemIds.length ?? null,
		favouritesOnly,
		onCategory: (c: string) => {
			categoryChosen.current = true;
			setCategory(c);
			setPage(1);
			setFavouritesOnly(false);
			setKind(null);
		},
		onFavourites: () => setFavouritesOnly((on) => !on),
		signedIn: Boolean(me),
	};

	return (
		<PageContainer className="max-w-7xl">
			<PageHeader
				actions={<CartButton />}
				description="Buy cosmetics, consumables and more with credits."
				title="Shop"
			/>
			<DealsShelf
				category={category}
				favouritesOnly={favouritesOnly}
				initialData={initialDeals}
				onInspect={setInspect}
				search={debounced}
			/>
			<div className="space-y-3">
				<div className="relative">
					<SearchIcon className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
					<Input
						aria-label="Search items"
						className="h-10 pl-9"
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Search items…"
						value={search}
					/>
				</div>
				<div className="hidden md:block">
					<ShopChips {...chipProps} />
				</div>
				<div className="flex flex-wrap items-center justify-between gap-2">
					<PhoneFilters
						active={Number(
							favouritesOnly || category !== DEFAULT_SHOP_FILTERS.category
						)}
						onClear={() => {
							categoryChosen.current = false;
							setCategory(DEFAULT_SHOP_FILTERS.category);
							setPage(1);
							setFavouritesOnly(false);
						}}
						showLabel="Show items"
					>
						<ShopChips {...chipProps} wrap />
					</PhoneFilters>
					<p className="text-muted-foreground text-sm max-md:order-last max-md:w-full">
						{shopSummary({
							category,
							favouritesOnly,
							search: debounced,
							total: perksOnly ? perks.length : (data?.total ?? null),
						})}
					</p>
					{perksOnly ? null : (
						<OptionSelect
							aria-label="Sort items"
							className="h-7 w-44"
							onValueChange={(v) => {
								setOrder(v);
								setPage(1);
							}}
							options={SHOP_ORDERS}
							value={order}
						/>
					)}
				</div>
				{groups.length > 1 ? (
					<SiteKindChips
						group={group}
						groups={groups}
						onGroup={(next) => {
							setKind(next);
							setPage(1);
						}}
					/>
				) : null}
				{siteLooks ? null : <PerkShelf items={perks} onOpen={setLook} />}
				{perksOnly ? null : (
					<ShopGrid
						faded={list.isPlaceholderData && !favouritesOnly}
						favouritesOnly={favouritesOnly}
						onInspect={setInspect}
						siteMatches={perks.length > 0}
						state={shownState}
					/>
				)}
				{favouritesOnly || perksOnly || !data ? null : (
					<InfiniteEnd
						count={data.items.length}
						nextHref={`${pathname}?${shopFiltersQuery(
							{ category, order, page: lastPage + 1, search: debounced },
							null,
							kind
						)}`}
						query={list}
						skeletonClassName="h-48 rounded-xl"
					/>
				)}
				{siteLooks ? <PerkShelf items={perks} onOpen={setLook} /> : null}
			</div>
			<ShopDialogs
				inspect={inspect}
				look={look}
				onInspect={setInspect}
				onLook={setLook}
			/>
		</PageContainer>
	);
}
