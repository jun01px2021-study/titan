"use client";

import { typeFilterName } from "@hype/contracts/item-type-filter";
import {
	BottomSheet,
	SheetBody,
	SheetFooter,
} from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@hype/ui/components/select";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { cn } from "@hype/ui/lib/utils";
import { SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";

import { formatNumber } from "@/lib/format";

import { FacetSelect, FilterField } from "./facet-select";
import { type PickerItem, SORT_LABELS } from "./model";
import { PickerSearch } from "./picker-search";
import type { ItemPickerState } from "./use-item-picker";

/** Sort, rarity, and type and class when the data has them. */
function PickerFilters<T extends PickerItem>({
	picker,
	labelled = false,
}: {
	picker: ItemPickerState<T>;
	labelled?: boolean;
}) {
	const { facets, query, set } = picker;
	return (
		<>
			<FilterField label="Sort" show={labelled}>
				<Select
					onValueChange={(v) =>
						v ? set({ sort: v as typeof query.sort }) : undefined
					}
					value={query.sort}
				>
					<SelectTrigger aria-label="Sort" className="w-full min-w-0">
						<SelectValue>
							{(v: string) =>
								SORT_LABELS[v as keyof typeof SORT_LABELS] ?? "Sort"
							}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{picker.sorts.map((s) => (
							<SelectItem key={s} value={s}>
								{SORT_LABELS[s]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</FilterField>
			<FilterField label="Rarity" show={labelled}>
				<FacetSelect
					anyLabel="All rarities"
					facets={facets.qualities}
					label="Rarity"
					onChange={(quality) => set({ quality })}
					value={query.quality}
				/>
			</FilterField>
			{facets.types.length > 0 ? (
				<FilterField label="Type" show={labelled}>
					<FacetSelect
						anyLabel="All types"
						display={typeFilterName}
						facets={facets.types}
						label="Item type"
						onChange={(type) => set({ type })}
						value={query.type}
					/>
				</FilterField>
			) : null}
			{facets.classes.length > 0 ? (
				<FilterField label="Class" show={labelled}>
					<FacetSelect
						anyLabel="All classes"
						facets={facets.classes}
						label="Class"
						onChange={(cls) => set({ cls })}
						value={query.cls}
					/>
				</FilterField>
			) : null}
		</>
	);
}

/** Grid columns for 2, 3 or 4 filters on a wide screen. */
const COLUMNS = ["", "", "grid-cols-2", "grid-cols-3", "grid-cols-4"];

/**
 * Search, then sort and filters (rarity, type and class when the data has
 * them). Popular is the default sort (#1366). On a phone the sort and
 * filters open in a bottom drawer from the Filters button by the search.
 */
export function PickerToolbar<T extends PickerItem>({
	picker,
	className,
}: {
	picker: ItemPickerState<T>;
	className?: string;
}) {
	const { facets, query, set } = picker;
	const phone = useIsMobile();
	const [sheet, setSheet] = useState(false);
	const extra = [facets.types, facets.classes].filter((f) => f.length > 0);
	const active = [query.quality, query.type, query.cls].filter(Boolean).length;
	return (
		<div className={cn("flex flex-col gap-2", className)}>
			<div className="flex gap-2">
				<PickerSearch
					onChange={(search) => set({ search })}
					placeholder="Search name or type"
					value={query.search}
				/>
				{phone ? (
					<Button
						aria-label={
							active ? `Sort and filters, ${active} on` : "Sort and filters"
						}
						onClick={() => setSheet(true)}
						type="button"
						variant="secondary"
					>
						<SlidersHorizontalIcon aria-hidden="true" />
						Filters
						{active ? (
							<span className="rounded-full bg-primary px-1.5 text-primary-foreground text-xs tabular-nums">
								{active}
							</span>
						) : null}
					</Button>
				) : null}
			</div>
			{phone ? (
				<BottomSheet
					onOpenChange={setSheet}
					open={sheet}
					title="Sort and filters"
				>
					<SheetBody className="flex flex-col gap-3 px-4 pt-1 pb-4">
						<PickerFilters labelled picker={picker} />
					</SheetBody>
					<SheetFooter className="flex gap-2 px-4 pb-4">
						<Button
							className="flex-1"
							disabled={!active}
							onClick={() => set({ cls: "", quality: "", type: "" })}
							type="button"
							variant="secondary"
						>
							Clear filters
						</Button>
						<Button
							className="flex-1"
							onClick={() => setSheet(false)}
							type="button"
						>
							Show {formatNumber(picker.results.length)}
						</Button>
					</SheetFooter>
				</BottomSheet>
			) : (
				<div className={cn("grid gap-2", COLUMNS[2 + extra.length])}>
					<PickerFilters picker={picker} />
				</div>
			)}
		</div>
	);
}
