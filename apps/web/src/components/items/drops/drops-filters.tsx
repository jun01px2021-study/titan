"use client";

import { NOTABLE_MIN_QUALITY } from "@hype/contracts/item-history-limits";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
import { useId, useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { FiltersButton } from "@/components/site/filters-button";
import { RememberedReset } from "@/components/site/remembered-list";
import { normalizeQuality } from "@/lib/items";

import { type DropFilters, HOW_CHIPS, QUALITY_OPTIONS } from "./drop-text";

/* The phone's filter sheet is a chunk of its own, loaded on first open. */
const FilterSheet = dynamic(
	() => import("@/components/site/filter-sheet").then((m) => m.FilterSheet),
	{ ssr: false }
);

/** The kind chips and the quality select; `stack` lays them out for the sheet. */
function FilterFields({
	filters,
	onFilters,
	stack = false,
}: {
	filters: DropFilters;
	onFilters: (next: DropFilters) => void;
	stack?: boolean;
}) {
	const qualityId = `${useId()}-quality`;
	return (
		<div
			className={cn(
				"flex flex-wrap gap-x-4 gap-y-3",
				stack ? "flex-col pb-2" : "items-center justify-between"
			)}
		>
			<fieldset className="flex min-w-0 flex-wrap gap-1.5">
				<legend className="sr-only">Kind of drop</legend>
				{HOW_CHIPS.map((chip) => {
					const active = filters.how === chip.value;
					return (
						<button
							aria-pressed={active}
							className={cn(
								"rounded-full px-3.5 py-1.5 font-semibold text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring",
								active
									? "bg-foreground text-background"
									: "bg-tint text-foreground hover:bg-tint-strong"
							)}
							key={chip.label}
							onClick={() => onFilters({ ...filters, how: chip.value })}
							type="button"
						>
							{chip.label}
						</button>
					);
				})}
			</fieldset>
			<div
				className={cn(
					"flex min-w-0 gap-2",
					stack ? "flex-col" : "items-center"
				)}
			>
				<label
					className="shrink-0 text-muted-foreground text-sm"
					htmlFor={qualityId}
				>
					Show
				</label>
				<OptionSelect
					className={stack ? "w-full" : undefined}
					id={qualityId}
					onValueChange={(next) =>
						onFilters({
							...filters,
							quality: normalizeQuality(next),
						})
					}
					options={[
						{
							label: `Notable: ${NOTABLE_MIN_QUALITY} and better, every unbox and gift`,
							value: "",
						},
						...QUALITY_OPTIONS.map((quality, rank) => ({
							label: rank === 0 ? "Everything" : `${quality} and better`,
							value: quality,
						})),
					]}
					value={filters.quality ?? ""}
				/>
			</div>
		</div>
	);
}

/**
 * The filters of the list: the kind of drop as chips (gifts, giveaway prizes
 * and staff grants are "Gifts"), and the lowest quality to show. Without a
 * quality the feed lists notable rows only. The page
 * keeps the state in the URL (`/drops?how=unbox&quality=Rare`), so a view
 * can be shared. On a phone they open from a Filters button in the shared
 * sheet from the bottom.
 */
export function DropsFilters({
	filters,
	onFilters,
}: {
	filters: DropFilters;
	onFilters: (next: DropFilters) => void;
}) {
	const [sheetOpen, setSheetOpen] = useState(false);
	const sheetMounted = useOpenedOnce(sheetOpen);
	const active = (filters.how ? 1 : 0) + (filters.quality ? 1 : 0);
	return (
		<>
			<div className="flex flex-wrap items-center gap-2">
				<FiltersButton
					active={active}
					className="md:hidden"
					onClick={() => setSheetOpen(true)}
				/>
				<div className="hidden md:block">
					<FilterFields filters={filters} onFilters={onFilters} />
				</div>
				<RememberedReset />
			</div>
			{sheetMounted ? (
				<FilterSheet
					canClear={active > 0}
					onClear={() => onFilters({ how: null, quality: null })}
					onOpenChange={setSheetOpen}
					open={sheetOpen}
					showLabel="Show drops"
				>
					<FilterFields filters={filters} onFilters={onFilters} stack />
				</FilterSheet>
			) : null}
		</>
	);
}
