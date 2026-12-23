"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@hype/ui/components/popover";
import { Switch } from "@hype/ui/components/switch";
import { XIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { FiltersButton } from "@/components/site/filters-button";
import { RememberedReset } from "@/components/site/remembered-list";
import { ITEM_QUALITIES } from "@/lib/items";

import { type BoardFilters, type ItemRef, NO_FILTERS } from "./board-query";
import { ItemSearch } from "./item-search";
import type { TradePostSort } from "./types";

/* The phone's filter sheet is a chunk of its own, loaded on first open. */
const FilterSheet = dynamic(
	() => import("@/components/site/filter-sheet").then((m) => m.FilterSheet),
	{ ssr: false }
);

const ANY_QUALITY = "any";
const SORTS: Record<TradePostSort, string> = {
	bumped: "Recently bumped",
	newest: "Newest",
};
const SORT_OPTIONS = Object.entries(SORTS).map(([value, label]) => ({
	label,
	value,
}));
const QUALITY_OPTIONS = [
	{ label: "Any quality", value: ANY_QUALITY },
	...ITEM_QUALITIES.map((quality) => ({ label: quality, value: quality })),
];

/** A filter that holds one catalogue item: a button that opens the search, or the picked item with a clear button. */
function ItemFilter({
	label,
	value,
	onChange,
}: {
	label: string;
	value: ItemRef | null;
	onChange: (value: ItemRef | null) => void;
}) {
	const [open, setOpen] = useState(false);
	if (value) {
		return (
			<span className="inline-flex h-8 max-w-full items-center gap-1 rounded-lg bg-brand/15 pr-1 pl-2.5 text-sm">
				<span className="text-muted-foreground">{label}:</span>
				<span className="truncate font-medium">{value.label}</span>
				<Button
					aria-label={`Remove the filter ${label}: ${value.label}`}
					onClick={() => onChange(null)}
					size="icon-xs"
					type="button"
					variant="ghost"
				>
					<XIcon />
				</Button>
			</span>
		);
	}
	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger
				render={<Button size="sm" type="button" variant="secondary" />}
			>
				{label} an item
			</PopoverTrigger>
			<PopoverContent align="start" className="w-72">
				<ItemSearch
					label={`${label} this item`}
					onPick={(item) => {
						onChange({
							id: item.id,
							label: `${item.quality} ${plainText(item.name)}`,
						});
						setOpen(false);
					}}
				/>
			</PopoverContent>
		</Popover>
	);
}

type SetFilters = (patch: Partial<BoardFilters>) => void;

/** Filters that narrow the board, the name search and the sort left out. */
function activeCount(f: BoardFilters): number {
	return (
		Number(f.fulfil) +
		Number(f.quality !== "") +
		[f.has, f.wants, f.item, f.user].filter(Boolean).length
	);
}

function SearchField({
	id,
	filters,
	set,
	label = true,
}: {
	id: string;
	filters: BoardFilters;
	set: SetFilters;
	/** A visible label (the computer's bar); the phone's bar names it for screen readers only. */
	label?: boolean;
}) {
	return (
		<div className="min-w-0 flex-1 space-y-1.5">
			<Label className={label ? undefined : "sr-only"} htmlFor={`${id}-q`}>
				Search by item name
			</Label>
			<Input
				autoComplete="off"
				id={`${id}-q`}
				onChange={(e) => set({ q: e.target.value })}
				placeholder="An item someone has or wants"
				type="search"
				value={filters.q}
			/>
		</div>
	);
}

function QualityField({
	id,
	filters,
	set,
}: {
	id: string;
	filters: BoardFilters;
	set: SetFilters;
}) {
	return (
		<div className="space-y-1.5">
			<Label htmlFor={`${id}-quality`}>Quality</Label>
			<OptionSelect
				className="w-full md:w-40"
				id={`${id}-quality`}
				onValueChange={(v) => set({ quality: v === ANY_QUALITY ? "" : v })}
				options={QUALITY_OPTIONS}
				value={filters.quality || ANY_QUALITY}
			/>
		</div>
	);
}

function SortField({
	id,
	filters,
	set,
	label = true,
}: {
	id: string;
	filters: BoardFilters;
	set: SetFilters;
	label?: boolean;
}) {
	return (
		<div className="min-w-0 space-y-1.5">
			<Label className={label ? undefined : "sr-only"} htmlFor={`${id}-sort`}>
				Sort
			</Label>
			<OptionSelect
				className="w-full md:w-44"
				id={`${id}-sort`}
				onValueChange={(v) => set({ sort: v as TradePostSort })}
				options={SORT_OPTIONS}
				placeholder="Sort"
				value={filters.sort}
			/>
		</div>
	);
}

/** The item chips and "Posts I can fulfil" (signed in). */
function ItemFilters({
	id,
	filters,
	set,
	signedIn,
}: {
	id: string;
	filters: BoardFilters;
	set: SetFilters;
	signedIn: boolean;
}) {
	return (
		<div className="flex flex-wrap items-center gap-2">
			<ItemFilter
				label="Has"
				onChange={(has) => set({ has })}
				value={filters.has}
			/>
			<ItemFilter
				label="Wants"
				onChange={(wants) => set({ wants })}
				value={filters.wants}
			/>
			{filters.item ? (
				<ItemFilter
					label="With"
					onChange={(item) => set({ item })}
					value={filters.item}
				/>
			) : null}
			{filters.user ? (
				<ItemFilter
					label="Posted by"
					onChange={(user) => set({ user })}
					value={filters.user}
				/>
			) : null}
			{signedIn ? (
				<span className="flex items-center gap-2 md:ml-auto">
					<Switch
						checked={filters.fulfil}
						id={`${id}-fulfil`}
						onCheckedChange={(fulfil) => set({ fulfil })}
					/>
					<Label htmlFor={`${id}-fulfil`}>Posts I can fulfil</Label>
				</span>
			) : null}
		</div>
	);
}

/**
 * The board's filters: item name, the item a post has or wants, quality,
 * "posts I can fulfil" (signed in) and the sort order. On a phone only the
 * name search, a Filters button and the sort show; the rest opens in the
 * shared sheet from the bottom.
 */
export function BoardFilterBar({
	filters,
	onChange,
	signedIn,
}: {
	filters: BoardFilters;
	onChange: (next: BoardFilters) => void;
	signedIn: boolean;
}) {
	const id = useId();
	const [sheetOpen, setSheetOpen] = useState(false);
	const sheetMounted = useOpenedOnce(sheetOpen);
	const set: SetFilters = (patch) => onChange({ ...filters, ...patch });
	const active = activeCount(filters);
	return (
		<>
			<section aria-label="Filters" className="space-y-2 md:hidden">
				<SearchField
					filters={filters}
					id={`${id}-phone`}
					label={false}
					set={set}
				/>
				<div className="flex items-center gap-2">
					<FiltersButton
						active={active}
						className="flex-1"
						onClick={() => setSheetOpen(true)}
					/>
					<div className="min-w-0 flex-1">
						<SortField
							filters={filters}
							id={`${id}-phone`}
							label={false}
							set={set}
						/>
					</div>
					<RememberedReset />
				</div>
			</section>
			<section
				aria-label="Filters"
				className="hidden space-y-3 rounded-xl bg-card p-4 md:block"
			>
				<div className="flex items-end gap-3">
					<SearchField filters={filters} id={id} set={set} />
					<QualityField filters={filters} id={id} set={set} />
					<SortField filters={filters} id={id} set={set} />
					<RememberedReset />
				</div>
				<ItemFilters filters={filters} id={id} set={set} signedIn={signedIn} />
			</section>
			{sheetMounted ? (
				<FilterSheet
					canClear={active > 0}
					onClear={() =>
						onChange({ ...NO_FILTERS, q: filters.q, sort: filters.sort })
					}
					onOpenChange={setSheetOpen}
					open={sheetOpen}
					showLabel="Show trade posts"
				>
					<div className="space-y-4 pb-2">
						<QualityField filters={filters} id={`${id}-sheet`} set={set} />
						<ItemFilters
							filters={filters}
							id={`${id}-sheet`}
							set={set}
							signedIn={signedIn}
						/>
					</div>
				</FilterSheet>
			) : null}
		</>
	);
}
