"use client";

import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";

import type { FitColumn } from "./data-table-fit";

interface SortColumn extends FitColumn {
	sort?: unknown;
}

/** What the menu calls a column. */
const labelOf = ({ header }: SortColumn): string =>
	header === "#" ? "Rank" : String(header);

/**
 * Sorts a table by a column that has no room on this screen: the picked one
 * takes a place in the table. Gone where every column is in view.
 */
export function TableSortMenu({
	className,
	columns,
	defaultId,
	onDefault,
	onSort,
	sortedId,
}: {
	className: string;
	columns: readonly SortColumn[];
	/** The column the table sorts by on its own. */
	defaultId: string | undefined;
	onDefault: () => void;
	onSort: (id: string) => void;
	sortedId: string | undefined;
}) {
	const named = columns.filter((c) => c.sort && typeof c.header === "string");
	const sorted = named.find((c) => c.id === sortedId);
	return (
		<div className={cn("ml-auto flex items-center gap-1.5", className)}>
			<span aria-hidden className="shrink-0 text-muted-foreground text-xs">
				Sort by
			</span>
			<OptionSelect
				aria-label="Sort by"
				className="h-8 w-40"
				onValueChange={(id) => (id === defaultId ? onDefault() : onSort(id))}
				// The place and the name are in view: their headers sort by them.
				options={named
					.filter((c) => c.fit === undefined || c.id === defaultId)
					.map((c) => ({ label: labelOf(c), value: c.id }))}
				placeholder={sorted ? labelOf(sorted) : "The board's order"}
				value={sortedId ?? ""}
			/>
		</div>
	);
}
