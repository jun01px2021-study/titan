"use client";

import {
	filterBaseType,
	kindFilter,
	kindOfFilter,
} from "@hype/contracts/item-type-filter";
import { SITE_LOOK_KINDS } from "@hype/contracts/site-look-kinds";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import { Switch } from "@hype/ui/components/switch";
import { cn } from "@hype/ui/lib/utils";
import { SearchIcon } from "lucide-react";
import { useId } from "react";

import { SiteKindChips } from "@/components/commerce/site-shop-shelf";
import {
	FacetSelect,
	FilterField,
	FilterPill,
} from "@/components/items/picker/facet-select";
import { CategoryChips } from "@/components/site/category-chips";
import { formatNumber } from "@/lib/format";

import { FilterSheetButton } from "./category-filter";
import { ANY, type GridFilters, SITE_LOOK } from "./category-url";
import { INVENTORY_ORDERS } from "./constants";
import { useGroupItems, writeGroupItems } from "./group-items";
import { countedCategories } from "./type-counts";
import type { InventoryFacets } from "./types";

const BOOK_NAMES: Record<string, string> = {
	in: "In your book",
	missing: "Not in your book yet",
};
const bookName = (value: string) => BOOK_NAMES[value] ?? value;

const bookFacets = (book: InventoryFacets["book"]) =>
	book
		? [
				{ count: book.in, value: "in" },
				{ count: book.missing, value: "missing" },
			]
		: [];

interface ItemFiltersProps {
	/** What each filter would list; undefined until the first page is in. */
	facets: InventoryFacets | undefined;
	filters: GridFilters;
	onChange: (change: Partial<GridFilters>) => void;
}

/** Rarity, collection book, "Tradable only" and "Unusual only", as in the item picker. */
function ItemFilters({
	facets,
	filters,
	inSheet = false,
	onChange,
}: ItemFiltersProps & { inSheet?: boolean }) {
	const mixed = facets && facets.locked > 0 && facets.tradable > 0;
	return (
		<>
			<FilterField label="Rarity" show={inSheet}>
				<div className={inSheet ? undefined : "w-40"}>
					<FacetSelect
						anyLabel="All rarities"
						facets={facets?.qualities ?? []}
						label="Rarity"
						onChange={(quality) => onChange({ quality })}
						value={filters.quality}
					/>
				</div>
			</FilterField>
			{facets?.book || filters.book ? (
				<FilterField label="Collection book" show={inSheet}>
					<div className={inSheet ? undefined : "w-48"}>
						<FacetSelect
							anyLabel="In the book or not"
							display={bookName}
							facets={bookFacets(facets?.book)}
							label="Collection book"
							onChange={(book) =>
								onChange({ book: book as GridFilters["book"] })
							}
							value={filters.book}
						/>
					</div>
				</FilterField>
			) : null}
			{mixed || filters.tradable ? (
				<FilterPill
					className={cn("shrink-0 text-xs", inSheet && "h-10 self-start px-4")}
					on={filters.tradable}
					onChange={(tradable) => onChange({ tradable })}
				>
					Tradable only
				</FilterPill>
			) : null}
			{facets?.unusual || filters.unusual ? (
				<FilterPill
					className={cn("shrink-0 text-xs", inSheet && "h-10 self-start px-4")}
					on={filters.unusual}
					onChange={(unusual) => onChange({ unusual })}
				>
					Unusual only
				</FilterPill>
			) : null}
		</>
	);
}

/** One tile per item, with how many (#1624); this browser remembers it. */
function GroupSwitch({ inSheet = false }: { inSheet?: boolean }) {
	const id = useId();
	const on = useGroupItems();
	return (
		<div
			className={cn(
				"flex shrink-0 items-center gap-2",
				inSheet && "h-10 justify-between"
			)}
		>
			<label
				className={cn(
					"cursor-pointer font-medium text-xs",
					inSheet && "text-sm"
				)}
				htmlFor={id}
			>
				Group same items
			</label>
			<Switch checked={on} id={id} onCheckedChange={writeGroupItems} />
		</div>
	);
}

/** The kinds of site look there are items of, and the chosen one. */
function LookKinds({
	category,
	facets,
	onCategory,
}: {
	category: string;
	facets: InventoryFacets | undefined;
	onCategory: (category: string) => void;
}) {
	const chosen = kindOfFilter(category)?.id ?? null;
	const found = new Set(facets?.types.map(({ value }) => value));
	const groups = SITE_LOOK_KINDS.filter(
		({ id }) => id === chosen || found.has(kindFilter(id))
	).map(({ id, plural }) => ({ id, label: plural }));
	return filterBaseType(category) === SITE_LOOK && groups.length > 0 ? (
		<SiteKindChips
			group={chosen}
			groups={groups}
			onGroup={(kind) => onCategory(kind ? kindFilter(kind) : SITE_LOOK)}
			wrap
		/>
	) : null;
}

/**
 * Everything that narrows the inventory's grid: search, sort, rarity,
 * "Tradable only" and the item types with how many of each there are, for
 * site looks their kinds too. On a phone all but search and sort open in the
 * filter drawer.
 */
export function InventoryFilters({
	categories,
	category,
	facets,
	filters,
	found,
	groups,
	onCategory,
	onChange,
	view,
}: ItemFiltersProps & {
	/** Every category, "Any" first. */
	categories: readonly string[];
	category: string;
	/** Items the filters leave, once known. */
	found: number | undefined;
	/** The grid can show one tile per item: "Group same items". */
	groups: boolean;
	onCategory: (category: string) => void;
	/** Chests are a list of their own, without these filters. */
	view: "chests" | "grid";
}) {
	const chests = view === "chests";
	const types = {
		...countedCategories(categories, facets),
		category: filterBaseType(category),
	};
	const kinds = (
		<LookKinds category={category} facets={facets} onCategory={onCategory} />
	);
	const itemFilters = { facets, filters, onChange };
	const active = [
		category !== ANY,
		view === "grid" && filters.quality,
		view === "grid" && filters.book,
		view === "grid" && filters.tradable,
		view === "grid" && filters.unusual,
	].filter(Boolean).length;
	return (
		<>
			<div className="mb-3 flex flex-wrap items-center gap-2">
				<div className={cn("relative min-w-56 flex-1", chests && "hidden")}>
					<SearchIcon className="absolute top-2 left-2.5 size-4 text-muted-foreground" />
					<Input
						aria-label="Search items"
						className="pl-8"
						onChange={(e) => onChange({ search: e.target.value })}
						placeholder="Search items…"
						value={filters.search}
					/>
				</div>
				<OptionSelect
					aria-label="Sort items"
					className={cn("w-48", chests && "hidden")}
					onValueChange={(v) => onChange({ order: Number(v) })}
					options={INVENTORY_ORDERS.map(([value, label]) => ({
						label,
						value: String(value),
					}))}
					placeholder="Sort"
					value={String(filters.order)}
				/>
				{view === "grid" ? (
					<div className="hidden items-center gap-2 md:flex">
						<ItemFilters {...itemFilters} />
						{groups ? <GroupSwitch /> : null}
					</div>
				) : null}
				<FilterSheetButton
					active={active}
					onClear={() => {
						onCategory(ANY);
						onChange({
							book: "",
							quality: "",
							tradable: false,
							unusual: false,
						});
					}}
					showLabel={
						view === "grid" && found !== undefined
							? `Show ${formatNumber(found)} ${found === 1 ? "item" : "items"}`
							: "Show items"
					}
				>
					{groups ? <GroupSwitch inSheet /> : null}
					{view === "grid" ? <ItemFilters {...itemFilters} inSheet /> : null}
					<FilterField label="Type" show>
						<CategoryChips
							{...types}
							className="flex"
							fold={false}
							onChange={onCategory}
						/>
						{kinds}
					</FilterField>
				</FilterSheetButton>
			</div>
			<div className="mb-5 hidden gap-3 md:grid">
				<CategoryChips {...types} className="flex" onChange={onCategory} />
				{kinds}
			</div>
		</>
	);
}
