"use client";

import { plainText } from "@hype/contracts/colour-codes";
import {
	filterBaseType,
	kindOfFilter,
	typeFilterName,
} from "@hype/contracts/item-type-filter";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { LockIcon, PackageIcon, XIcon } from "lucide-react";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { ArcadeAgeGate } from "@/components/age/arcade-age-gate";
import { PlayRewardPop } from "@/components/arcade/play-reward";
import { SITE_SHELF_HREF } from "@/components/commerce/shop-filters";
import { BackpackCosmetics } from "@/components/flair/backpack-cosmetics";
import {
	ItemGrid,
	ItemGridSkeleton,
	ItemTile,
} from "@/components/items/item-tile";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryState } from "@/components/site/query-state";
import { RememberedList } from "@/components/site/remembered-list";
import { useFlags } from "@/hooks/use-flags";
import { ApiError } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import {
	CHESTS,
	categoryFromParam,
	filtersFromParams,
	type GridFilters,
	inventoryCategories,
	rememberedFilters,
	SITE_LOOK,
	withCategory,
	withFilters,
} from "./category-url";
import { InventoryFilters } from "./grid-filters";
import { type GridView, isNarrowed } from "./grid-view";
import { useGroupItems } from "./group-items";
import { useDebounced } from "./hooks";
import { ModeAlert, ModeToggles, useQuickAction } from "./inventory-modes";
import { ItemWindows, openItem, useCopiesWindow } from "./item-windows";
import { LoadMoreItems } from "./load-more-items";
import { NewItemsBar, useNewItems } from "./new-items";
import type { InventoryMode, InventoryPage, InventoryRow } from "./types";
import { useAskedItem, useScrollToShown, useShownItem } from "./use-asked-item";
import { useItemPages } from "./use-item-pages";

/* Opening chests loads when it is needed: only the Chests view of your own backpack. */
const ChestOpener = dynamic(
	() => import("./chest-opener").then((m) => m.ChestOpener),
	{ loading: () => <ItemGridSkeleton /> }
);

/**
 * Writes the search, the sort and the filters into the address, so Back from
 * an item's history page (or a reload) shows the same items again (#1473).
 */
function useFiltersInAddress({
	book,
	fresh,
	item,
	order,
	quality,
	search,
	tradable,
	unusual,
}: GridFilters) {
	const pathname = usePathname();
	// Following a link to another mode drops them from the address: put back.
	const params = useSearchParams().toString();
	useEffect(() => {
		const written = filtersFromParams(new URLSearchParams(params));
		// The address itself: `show` may just have been taken out of it (#1778).
		const now = window.location.search;
		const query = withFilters(now, {
			book,
			fresh,
			item,
			order,
			quality,
			search,
			tradable,
			unusual,
		});
		if (
			window.location.pathname === pathname &&
			query !== withFilters(now, written)
		) {
			window.history.replaceState(null, "", `${pathname}${query}`);
		}
	}, [
		book,
		fresh,
		item,
		order,
		params,
		pathname,
		quality,
		search,
		tradable,
		unusual,
	]);
}

/** Tiles above the fold get eager, high-priority images. */
const PRIORITY_TILES = 4;

/** inventory.php + load_inventory_items.php */

export function InventoryBrowser({
	user,
	mode = "inspect",
	initialPage,
}: {
	user: string;
	mode?: InventoryMode;
	/**
	 * First page of the default view (category Any, order 1, no search),
	 * fetched by the server page so the grid is in the first HTML.
	 */
	initialPage?: InventoryPage;
}) {
	const isMine = user === "me";
	const { minor } = useFlags();
	// The address holds the category (?category=Chest) and the filters:
	// linkable, and they survive a reload and Back. Next passes replaceState
	// on to useSearchParams.
	const pathname = usePathname();
	const params = useSearchParams();
	const [asked] = useState(() => filtersFromParams(params));
	const [filters, setFilters] = useState(asked);
	// What each filter would list. Kept while the next view loads, so the
	// counts and the chips stay put.
	const [facets, setFacets] = useState(initialPage?.facets);
	const owned = facets?.types.map(({ value }) => value);
	const category = categoryFromParam(params.get("category"), isMine, owned);
	const setCategory = (name: string) =>
		window.history.replaceState(
			null,
			"",
			`${pathname}${withCategory(params.toString(), name)}`
		);
	// Your own looks stand beside how you look on the site (#1525).
	const looks =
		isMine && mode === "inspect" && filterBaseType(category) === SITE_LOOK;
	// Your own chests open right here (18+).
	const chests = isMine && mode === "inspect" && !minor && category === CHESTS;
	const [inspecting, setInspecting] = useState<string | null>(null);
	const copies = useCopiesWindow();
	const debouncedSearch = useDebounced(filters.search, 400);
	// Items that arrived since you last looked (#226).
	const fresh = useNewItems(
		isMine && mode === "inspect",
		setInspecting,
		asked.fresh
	);
	useAskedItem("inspect", (id) => fresh.inspect(id, true));
	// "Show in inventory" lists every present, whatever was filtered before.
	const shown = useShownItem(() => {
		setInspecting(null);
		copies.setOpen(false);
		setFilters(filtersFromParams(new URLSearchParams()));
		if (fresh.only) {
			fresh.toggle();
		}
	});
	const listMode = useListMode(mode, filters.item || shown.id);
	const grouped = listMode === "group";
	const view: GridView = {
		...filters,
		category,
		fresh: fresh.only,
		mode: listMode,
		presents: grouped,
		search: debouncedSearch,
	};
	useFiltersInAddress(view);
	// Chests come from their own list.
	const query = useItemPages(user, view, !chests, {
		mode,
		page: initialPage,
	});
	const first = query.data?.pages[0];
	if (first?.facets && first.facets !== facets) {
		setFacets(first.facets);
	}

	const quick = useQuickAction(mode);

	// The chests, without this query, still know whose inventory it is.
	const head = first ?? initialPage;
	const owner = head?.owner;
	const error = query.error instanceof ApiError ? query.error : null;
	const inspects = mode === "inspect" || !owner?.isOwner;

	if (error?.status === 403 || error?.status === 404) {
		return <InventoryUnavailable error={error} />;
	}

	return (
		<PageContainer>
			<PageHeader
				actions={owner?.isOwner ? <ModeToggles mode={mode} /> : null}
				description={inventoryCount(head)}
				title={inventoryTitle(owner)}
			/>

			{owner?.isOwner ? <ModeAlert mode={mode} /> : null}

			<RememberedList
				choices="sort rarity book tradable unusual"
				className="block"
				go={(href) => {
					shown.clear();
					setFilters((now) => rememberedFilters(href, now));
				}}
				linkedBy="q category item new inspect show"
				name="inventory"
			>
				<InventoryFilters
					categories={inventoryCategories(isMine, owned)}
					category={category}
					facets={facets}
					filters={filters}
					found={first?.total}
					groups={mode === "inspect" && !chests}
					onCategory={(name) => {
						shown.clear();
						setCategory(name);
					}}
					onChange={(change) => {
						shown.clear();
						setFilters((now) => ({ ...now, ...change }));
					}}
					view={chests ? "chests" : "grid"}
				/>

				{chests ? (
					<ArcadeAgeGate stay>
						<ChestOpener
							onInspect={(id) => fresh.inspect(id, fresh.count > 0)}
						/>
					</ArcadeAgeGate>
				) : (
					<ItemsView
						isMine={isMine}
						looks={looks}
						news={<NewItemsBar items={fresh} />}
						onEveryItem={() => setFilters((now) => ({ ...now, item: "" }))}
						onPick={(row) => {
							shown.clear();
							return inspects
								? openItem(row, grouped, copies, fresh)
								: quick.mutate(row);
						}}
						pendingId={quick.isPending ? quick.variables?.id : undefined}
						query={query}
						shownId={shown.id}
						view={view}
					/>
				)}
			</RememberedList>

			<ItemWindows
				copies={copies}
				inspecting={inspecting}
				onInspect={fresh.inspect}
				onInspectClose={() => setInspecting(null)}
				user={user}
				view={view}
			/>
			{/* The XP an opened chest paid (#989). */}
			{isMine ? <PlayRewardPop /> : null}
		</PageContainer>
	);
}

/** The grid itself, with what it lists above it. */
function ItemsView({
	isMine,
	looks,
	news,
	onEveryItem,
	onPick,
	pendingId,
	query,
	shownId,
	view,
}: {
	isMine: boolean;
	/** The player's own site looks: how they look goes beside the grid. */
	looks: boolean;
	/** The "new items" bar. */
	news: ReactNode;
	onEveryItem: () => void;
	onPick: (row: InventoryRow) => void;
	/** The item a click is changing right now. */
	pendingId: string | undefined;
	query: ReturnType<typeof useItemPages>;
	/** "Show in inventory": this item is marked. */
	shownId: string;
	view: GridView;
}) {
	const pages = query.data?.pages;
	const items = pages?.flatMap((page) => page.items) ?? [];
	useScrollToShown(shownId, items, query);
	const grouped = view.mode === "group";
	const list = (
		<>
			<div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
				<span className="text-muted-foreground text-xs">
					{resultText(
						typeFilterName(view.category),
						view.search,
						pages?.[0]?.total,
						grouped
					)}
				</span>
				<OneItemChip
					first={items[0]}
					onClear={onEveryItem}
					wanted={view.item}
				/>
				{news}
			</div>
			<QueryState
				empty={
					<NoItems
						looks={filterBaseType(view.category) === SITE_LOOK}
						narrowed={isNarrowed(view)}
					/>
				}
				error={query.error}
				errorTitle="Couldn't load this inventory"
				isEmpty={items.length === 0}
				loading={query.isPending}
				onRetry={() => query.refetch()}
				skeleton={<ItemGridSkeleton />}
			>
				<ItemGrid>
					{items.map((row, index) => (
						<ItemTile
							copyId={isMine ? row.id : undefined}
							count={grouped ? row.count : undefined}
							disabled={pendingId === row.id}
							favourite={row.favourite}
							item={row}
							key={row.id}
							onClick={() => onPick(row)}
							priority={index < PRIORITY_TILES}
							selected={row.id === shownId}
						/>
					))}
				</ItemGrid>
			</QueryState>
			{/* Endless scroll: the next page loads as the grid's end comes near. */}
			<LoadMoreItems query={query} />
		</>
	);
	return looks ? (
		<BackpackCosmetics
			earned={!isNarrowed({ ...view, search: "" })}
			kind={kindOfFilter(view.category)?.id}
			search={view.search}
		>
			{list}
		</BackpackCosmetics>
	) : (
		list
	);
}

/** One tile per item (#1624), but not where a single item is asked for. */
function useListMode(mode: InventoryMode, item: string): GridView["mode"] {
	return useGroupItems() && mode === "inspect" && !item ? "group" : mode;
}

/** "120 items · 3 in games" under the title. */
function inventoryCount(head: InventoryPage | undefined): string {
	if (!head) {
		return "Browse and manage your inventory.";
	}
	const total = `${formatNumber(head.summary.total)} items`;
	return head.owner.isOwner
		? `${total} · ${formatNumber(head.summary.held)} in games`
		: total;
}

/** The line above the grid: the type or the search, and how many. */
function resultText(
	categoryName: string,
	search: string,
	total: number | undefined,
	grouped: boolean
): string {
	const label = search
		? `Results: "${search}" in ${categoryName}`
		: categoryName;
	if (total === undefined) {
		return label;
	}
	const kinds = total === 1 ? "different item" : "different items";
	return `${label} · ${formatNumber(total)}${grouped ? ` ${kinds}` : ""}`;
}

function inventoryTitle(owner: InventoryPage["owner"] | undefined): string {
	if (!owner) {
		return "Inventory";
	}
	return owner.isOwner ? "My Inventory" : `${owner.name}'s Inventory`;
}

/** Only one item is listed (`?item=`, #1619): which one, and back to all. */
function OneItemChip({
	first,
	onClear,
	wanted,
}: {
	first: InventoryRow | undefined;
	onClear: () => void;
	wanted: string;
}) {
	return wanted ? (
		<Button
			aria-label="Show every item again"
			className="h-7 rounded-full px-2.5 text-xs"
			onClick={onClear}
			size="sm"
			variant="secondary"
		>
			Only {first ? plainText(first.name) : "one item"}
			<XIcon aria-hidden className="size-3.5" />
		</Button>
	) : null;
}

function NoItems({ looks, narrowed }: { looks: boolean; narrowed: boolean }) {
	return (
		<Empty className="border border-dashed">
			<EmptyHeader>
				<EmptyTitle>
					{narrowed
						? "No items match these filters."
						: "No items found of this item type."}
				</EmptyTitle>
			</EmptyHeader>
			{looks && !narrowed ? (
				<Button
					nativeButton={false}
					render={<Link href={SITE_SHELF_HREF as Route} />}
					variant="outline"
				>
					Browse them in the Shop
				</Button>
			) : null}
		</Empty>
	);
}

function InventoryUnavailable({ error }: { error: ApiError }) {
	const isPrivate = error.status === 403;
	return (
		<PageContainer>
			<Empty className="border border-dashed">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						{isPrivate ? <LockIcon /> : <PackageIcon />}
					</EmptyMedia>
					<EmptyTitle>
						{isPrivate
							? "This inventory is private"
							: "This inventory does not exist"}
					</EmptyTitle>
					<EmptyDescription>{error.message}</EmptyDescription>
				</EmptyHeader>
				<Button
					nativeButton={false}
					render={<Link href="/inventory/search" />}
					variant="outline"
				>
					Search inventories
				</Button>
			</Empty>
		</PageContainer>
	);
}
