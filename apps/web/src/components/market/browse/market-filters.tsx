"use client";

import { typeFilterName } from "@hype/contracts/item-type-filter";
import type { BrowsePage } from "@hype/contracts/market-browse";
import {
	BROWSE_MODES,
	BROWSE_SORTS,
	type BrowseSort,
} from "@hype/contracts/market-browse-limits";
import { Input } from "@hype/ui/components/input";
import { useId, useState } from "react";

import {
	FacetSelect,
	FilterChip,
	FilterField,
	SortSelect as SharedSortSelect,
} from "@/components/site/filter-controls";
import { isSubmitEnter } from "@/lib/keys";
import { steamSignInUrl } from "@/lib/steam-sign-in";

import {
	type MarketFilters,
	MODE_LABELS,
	priceCents,
	SORT_LABELS,
} from "./filters";

export interface FilterControlsProps {
	/** Types and qualities on the market now; undefined while the list loads. */
	facets: BrowsePage["facets"] | undefined;
	filters: MarketFilters;
	/** A filter changed. The caller goes back to page 1. */
	onChange: (patch: Partial<MarketFilters>) => void;
	signedIn: boolean;
}

/**
 * One end of the price range, in dollars. It is applied when the field is
 * left or Enter is pressed, not on every key; text that is not an amount
 * stays in the field, marked, and is not applied.
 */
function PriceField({
	id,
	label,
	value,
	onCommit,
}: {
	id: string;
	label: string;
	value: string;
	onCommit: (value: string) => void;
}) {
	const [text, setText] = useState(value);
	// The filter changed from outside (Back, "Clear filters"): follow it.
	const [seen, setSeen] = useState(value);
	if (seen !== value) {
		setSeen(value);
		setText(value);
	}
	const invalid = text.trim() !== "" && priceCents(text) === undefined;
	const commit = () => {
		const next = text.trim();
		if (!invalid && next !== value) {
			onCommit(next);
		}
	};
	return (
		<Input
			aria-invalid={invalid || undefined}
			aria-label={label}
			className="w-full"
			id={id}
			inputMode="decimal"
			onBlur={commit}
			onChange={(event) => setText(event.target.value)}
			onKeyDown={(event) => {
				if (isSubmitEnter(event)) {
					commit();
				}
			}}
			placeholder={label}
			value={text}
		/>
	);
}

/**
 * Every filter of the grid. `stack` lays the fields under each other (the
 * phone sheet); otherwise they sit in a row that wraps. Each change is applied
 * at once and written to the page link by the caller.
 */
export function FilterControls({
	filters,
	facets,
	signedIn,
	onChange,
	stack = false,
}: FilterControlsProps & { stack?: boolean }) {
	const id = useId();
	return (
		<div
			className={
				stack ? "grid gap-4" : "flex flex-wrap items-end gap-x-3 gap-y-3"
			}
		>
			<FilterField
				className={stack ? undefined : "w-44"}
				htmlFor={`${id}-type`}
				label="Type"
			>
				<FacetSelect
					all="All types"
					facets={facets?.types}
					id={`${id}-type`}
					name={typeFilterName}
					onChange={(type) => onChange({ type })}
					value={filters.type}
				/>
			</FilterField>
			<FilterField
				className={stack ? undefined : "w-40"}
				htmlFor={`${id}-quality`}
				label="Quality"
			>
				<FacetSelect
					all="All qualities"
					facets={facets?.qualities}
					id={`${id}-quality`}
					onChange={(quality) => onChange({ quality })}
					value={filters.quality}
				/>
			</FilterField>
			<FilterField
				className={stack ? undefined : "w-48"}
				label="Lowest price, $"
			>
				<div className="flex items-center gap-1.5">
					<PriceField
						id={`${id}-min`}
						label="From"
						onCommit={(min) => onChange({ min })}
						value={filters.min}
					/>
					<span aria-hidden="true" className="text-muted-foreground text-xs">
						to
					</span>
					<PriceField
						id={`${id}-max`}
						label="To"
						onCommit={(max) => onChange({ max })}
						value={filters.max}
					/>
				</div>
			</FilterField>
			<FilterField label="Sold for">
				<div className="flex flex-wrap gap-1.5">
					{BROWSE_MODES.map((mode) => (
						<FilterChip
							key={mode}
							onClick={() => onChange({ mode })}
							pressed={filters.mode === mode}
						>
							{MODE_LABELS[mode]}
						</FilterChip>
					))}
				</div>
			</FilterField>
			<FilterField label="For me">
				{signedIn ? (
					<div className="flex flex-wrap gap-1.5">
						<FilterChip
							onClick={() => onChange({ afford: !filters.afford })}
							pressed={filters.afford}
						>
							I can afford
						</FilterChip>
						<FilterChip
							onClick={() => onChange({ tradable: !filters.tradable })}
							pressed={filters.tradable}
						>
							I can trade for it
						</FilterChip>
					</div>
				) : (
					<p className="flex h-8 items-center text-muted-foreground text-sm">
						<a
							className="font-medium text-foreground underline-offset-4 hover:underline"
							href={steamSignInUrl("/market")}
						>
							Sign in
						</a>
						<span className="pl-1">to filter by your credits and items.</span>
					</p>
				)}
			</FilterField>
		</div>
	);
}

/** The order of the grid. */
export function SortSelect({
	sort,
	onChange,
	className,
}: {
	sort: BrowseSort;
	onChange: (sort: BrowseSort) => void;
	className?: string;
}) {
	return (
		<SharedSortSelect
			className={className}
			label="Sort the items"
			labels={SORT_LABELS}
			onChange={onChange}
			sort={sort}
			sorts={BROWSE_SORTS}
		/>
	);
}
