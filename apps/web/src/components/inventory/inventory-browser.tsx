"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { itemTypeName } from "@hype/contracts/item-type-names";
import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";
import { cn } from "@hype/ui/lib/utils";
import {
	type InfiniteData,
	type UseInfiniteQueryResult,
	useInfiniteQuery,
	useMutation,
} from "@tanstack/react-query";
import {
	HeartIcon,
	LockIcon,
	PackageIcon,
	SearchIcon,
	ShoppingCartIcon,
	Trash2Icon,
	XIcon,
	ZapIcon,
} from "lucide-react";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArcadeAgeGate } from "@/components/age/arcade-age-gate";
import { PlayRewardPop } from "@/components/arcade/play-reward";
import { creditsToastIcon } from "@/components/core/credits-toast";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { BackpackCosmetics } from "@/components/flair/backpack-cosmetics";
import { CategoryChips } from "@/components/site/category-chips";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryState } from "@/components/site/query-state";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { ApiError, api } from "@/lib/api-client";
import { formatCredits, formatNumber } from "@/lib/format";
import { toast } from "@/lib/toast";
import { CategorySheetButton } from "./category-filter";
import {
	CHESTS,
	COSMETICS,
	categoryFromParam,
	filtersFromParams,
	type GridFilters,
	inventoryCategories,
	withCategory,
	withFilters,
} from "./category-url";
import { INVENTORY_ORDERS } from "./constants";
import {
	type GridView,
	isFirstView,
	nextPageOf,
	pageParams,
} from "./grid-view";
import {
	INVENTORY_KEY,
	toastError,
	useDebounced,
	useInvalidateInventory,
} from "./hooks";
import { ItemGrid, ItemGridSkeleton, ItemTile } from "./item-tile";
import { LoadMoreItems } from "./load-more-items";
import { NewItemsBar, useNewItems } from "./new-items";
import type { InventoryMode, InventoryPage, InventoryRow } from "./types";

/* The inspect dialog (and its owner actions) loads the first time it opens. */
const InspectDialog = dynamic(
	() => import("./inspect-dialog").then((m) => m.InspectDialog),
	{ ssr: false }
);

/* So does opening chests: only the Chests view of your own backpack. */
const ChestOpener = dynamic(
	() => import("./chest-opener").then((m) => m.ChestOpener),
	{ loading: () => <ItemGridSkeleton /> }
);

const MODES: {
	mode: InventoryMode;
	label: string;
	hint: string;
	icon: typeof HeartIcon;
}[] = [
	{
		hint: "Quicksell mode: click on an item to instantly sell it back to the shop",
		icon: ShoppingCartIcon,
		label: "Quicksell",
		mode: "sell",
	},
	{
		hint: "Quick delete mode: click on an item to instantly and permanently delete it",
		icon: Trash2Icon,
		label: "Quick delete",
		mode: "delete",
	},
	{
		hint: "Quick favourite mode: click on an item to instantly (un)favourite it",
		icon: HeartIcon,
		label: "Quick favourite",
		mode: "favourite",
	},
	{
		hint: "Speed favourite mode: similar items are grouped together; click to (un)favourite every copy",
		icon: ZapIcon,
		label: "Speed favourite",
		mode: "group",
	},
];

/** What a click on an item does in the quick modes. */
function useQuickAction(mode: InventoryMode) {
	const invalidate = useInvalidateInventory();
	return useMutation({
		mutationFn: async (row: InventoryRow) => {
			if (mode === "sell") {
				const res = await api.post<{ payout: number }>(
					`/api/inventory/items/${row.id}/sell`
				);
				return `${row.quality} ${plainText(row.name)} was successfully sold for ${formatCredits(res.payout)}.`;
			}
			if (mode === "delete") {
				await api.delete(`/api/inventory/items/${row.id}`);
				return `${row.quality} ${plainText(row.name)} was deleted.`;
			}
			if (mode === "group") {
				await api.post("/api/inventory/items/favourite", {
					favourite: !row.favourite,
					itemId: row.itemId,
				});
			} else {
				await api.post(`/api/inventory/items/${row.id}/favourite`, {
					favourite: !row.favourite,
				});
			}
			return `${row.quality} ${plainText(row.name)} ${row.favourite ? "unfavourited" : "favourited"}.`;
		},
		onError: toastError,
		onSuccess: async (message) => {
			toast.success(message, {
				icon: mode === "sell" ? creditsToastIcon : undefined,
			});
			await invalidate();
		},
	});
}

/** Says which quick mode is on, with the way out. */
function ModeAlert({ mode }: { mode: InventoryMode }) {
	const activeMode = MODES.find((m) => m.mode === mode);
	return activeMode ? (
		<Alert className="mb-4">
			<activeMode.icon />
			<AlertTitle>{activeMode.label}</AlertTitle>
			<AlertDescription className="flex flex-wrap items-center justify-between gap-2">
				{activeMode.hint}
				<Button
					nativeButton={false}
					render={<Link href="/inventory" />}
					size="sm"
					variant="outline"
				>
					<XIcon />
					Exit {activeMode.label.toLowerCase()}
				</Button>
			</AlertDescription>
		</Alert>
	) : null;
}

/** Search and sort are the grid's; the Chests view has neither. */
function SearchAndSort({
	hidden,
	onOrder,
	onSearch,
	order,
	search,
}: {
	hidden: boolean;
	onOrder: (order: number) => void;
	onSearch: (search: string) => void;
	order: number;
	search: string;
}) {
	return (
		<>
			<div className={cn("relative min-w-56 flex-1", hidden && "hidden")}>
				<SearchIcon className="absolute top-2 left-2.5 size-4 text-muted-foreground" />
				<Input
					aria-label="Search items"
					className="pl-8"
					onChange={(e) => onSearch(e.target.value)}
					placeholder="Search items…"
					value={search}
				/>
			</div>
			<OptionSelect
				aria-label="Sort items"
				className={cn("w-48", hidden && "hidden")}
				onValueChange={(v) => onOrder(Number(v))}
				options={INVENTORY_ORDERS.map(([value, label]) => ({
					label,
					value: String(value),
				}))}
				placeholder="Sort"
				value={String(order)}
			/>
		</>
	);
}

/**
 * Writes the search, the sort and "new only" into the address, so Back from an
 * item's history page (or a reload) shows the same items again (#1473).
 */
function useFiltersInAddress({ fresh, order, search }: GridFilters) {
	const pathname = usePathname();
	// Following a link to another mode drops them from the address: put back.
	const params = useSearchParams().toString();
	useEffect(() => {
		const written = filtersFromParams(new URLSearchParams(params));
		const query = withFilters(params, { fresh, order, search });
		if (
			window.location.pathname === pathname &&
			query !== withFilters(params, written)
		) {
			window.history.replaceState(null, "", `${pathname}${query}`);
		}
	}, [fresh, order, params, pathname, search]);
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
	const { data: me } = useMe();
	const { minor } = useFlags();
	// The address holds the category (?category=Chest) and the filters:
	// linkable, and they survive a reload and Back. Next passes replaceState
	// on to useSearchParams.
	const pathname = usePathname();
	const params = useSearchParams();
	const [asked] = useState(() => filtersFromParams(params));
	const [search, setSearch] = useState(asked.search);
	const category = categoryFromParam(params.get("category"), isMine);
	const setCategory = (name: string) =>
		window.history.replaceState(
			null,
			"",
			`${pathname}${withCategory(params.toString(), name)}`
		);
	const cosmetics = category === COSMETICS;
	// Your own chests open right here (18+).
	const chests = isMine && mode === "inspect" && !minor && category === CHESTS;
	const categories = inventoryCategories(isMine);
	const [order, setOrder] = useState(asked.order);
	const [inspecting, setInspecting] = useState<string | null>(null);
	const inspectMounted = useOpenedOnce(inspecting !== null);
	const debouncedSearch = useDebounced(search, 400);
	// Items that arrived since you last looked (#226).
	const fresh = useNewItems(
		isMine && mode === "inspect",
		setInspecting,
		asked.fresh
	);
	useFiltersInAddress({ fresh: fresh.only, order, search: debouncedSearch });

	const view: GridView = {
		category,
		fresh: fresh.only,
		mode,
		order,
		search: debouncedSearch,
	};
	const query = useInfiniteQuery({
		// Cosmetics come from the Flair API, chests from their own list.
		enabled: !(cosmetics || chests),
		getNextPageParam: nextPageOf,
		initialData:
			initialPage && isFirstView(view)
				? { pageParams: [1], pages: [initialPage] }
				: undefined,
		initialPageParam: 1,
		queryFn: ({ pageParam }) =>
			api.get<InventoryPage>(
				`/api/inventory/users/${encodeURIComponent(user)}/items`,
				pageParams(view, pageParam)
			),
		queryKey: [...INVENTORY_KEY, "items", user, view],
		// `initialData` is optional: the result can still be pending.
	}) as UseInfiniteQueryResult<InfiniteData<InventoryPage>>;

	const quick = useQuickAction(mode);

	const first = query.data?.pages[0];
	// The views without this query still know whose inventory it is.
	const head = first ?? initialPage;
	const owner = head?.owner;
	const items = query.data?.pages.flatMap((p) => p.items) ?? [];
	const error = query.error instanceof ApiError ? query.error : null;
	const categoryName = itemTypeName(category);
	const resultLabel = resultText(categoryName, debouncedSearch, first?.total);
	const inspects = mode === "inspect" || !owner?.isOwner;
	const pick = (row: InventoryRow) =>
		inspects ? fresh.inspect(row.id, row.unseen === true) : quick.mutate(row);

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

			<div className="mb-3 flex flex-wrap items-center gap-2">
				<SearchAndSort
					hidden={chests}
					onOrder={setOrder}
					onSearch={setSearch}
					order={order}
					search={search}
				/>
				<CategorySheetButton
					categories={categories}
					category={category}
					onChange={setCategory}
				/>
			</div>

			<CategoryChips
				categories={categories}
				category={category}
				className="mb-5 hidden md:flex"
				onChange={setCategory}
			/>

			{cosmetics ? (
				<BackpackCosmetics
					owner={me?.profile?.steamId ?? ""}
					search={debouncedSearch}
				/>
			) : null}
			{chests ? (
				<ArcadeAgeGate stay>
					<ChestOpener onInspect={(id) => fresh.inspect(id, fresh.count > 0)} />
				</ArcadeAgeGate>
			) : null}
			{cosmetics || chests ? null : (
				<>
					<div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
						<span className="text-muted-foreground text-xs">{resultLabel}</span>
						<NewItemsBar items={fresh} />
					</div>
					<QueryState
						empty={
							<Empty className="border border-dashed">
								<EmptyHeader>
									<EmptyTitle>No items found of this item type.</EmptyTitle>
								</EmptyHeader>
							</Empty>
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
									count={mode === "group" ? row.count : undefined}
									disabled={quick.isPending && quick.variables?.id === row.id}
									favourite={row.favourite}
									item={row}
									key={row.id}
									onClick={() => pick(row)}
									priority={index < PRIORITY_TILES}
								/>
							))}
						</ItemGrid>
					</QueryState>
					{/* Endless scroll: the next page loads as the grid's end comes near. */}
					<LoadMoreItems query={query} />
				</>
			)}

			{inspectMounted ? (
				<InspectDialog
					id={inspecting}
					onOpenChange={(open) => (open ? null : setInspecting(null))}
				/>
			) : null}
			{/* The XP an opened chest paid (#989). */}
			{isMine ? <PlayRewardPop /> : null}
		</PageContainer>
	);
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
	total: number | undefined
): string {
	const label = search
		? `Results: "${search}" in ${categoryName}`
		: categoryName;
	return total === undefined ? label : `${label} · ${formatNumber(total)}`;
}

function inventoryTitle(owner: InventoryPage["owner"] | undefined): string {
	if (!owner) {
		return "Inventory";
	}
	return owner.isOwner ? "My Inventory" : `${owner.name}'s Inventory`;
}

function ModeToggles({ mode }: { mode: InventoryMode }) {
	return (
		<div className="flex items-center gap-1">
			{MODES.map((m) => (
				<Tooltip key={m.mode}>
					<TooltipTrigger
						render={
							<Button
								aria-label={m.label}
								nativeButton={false}
								render={
									<Link
										href={
											(mode === m.mode
												? "/inventory"
												: `/inventory?mode=${m.mode}`) as Route
										}
									/>
								}
								size="icon-sm"
								variant={mode === m.mode ? "default" : "outline"}
							/>
						}
					>
						<m.icon />
					</TooltipTrigger>
					<TooltipContent>{m.hint}</TooltipContent>
				</Tooltip>
			))}
		</div>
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
