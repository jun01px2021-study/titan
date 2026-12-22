"use client";

import { Button } from "@hype/ui/components/button";
import { useMemo } from "react";

import { useSearchText } from "../content/use-search-text";
import { FilterBar, FilterChips, SearchField, SortSelect } from "./controls";
import {
	ALL,
	applyListTools,
	type ListFilter,
	type ListSort,
} from "./list-tools-rows";
import { useUrlFilters } from "./use-url-filters";

const NO_FILTERS: readonly never[] = [];

/** What `ListTools` and `NoListMatch` need from `useListTools`. */
export interface ListToolsState {
	clear: () => void;
	filters: { count: number; label: string; value: string }[];
	setShow: (value: string) => void;
	setSort: (value: string) => void;
	setText: (value: string) => void;
	show: string;
	sort: string;
	sorts: { label: string; value: string }[];
	text: string;
	total: number;
}

/**
 * Search, filter and sort for a staff list that is loaded whole, kept in the
 * address (`q`, `show`, `sort`) so it survives Back and a reload. The first
 * sort is the default. A second list on the same page needs a `prefix`.
 */
export function useListTools<T>({
	rows = NO_FILTERS,
	textOf,
	sorts,
	filters = NO_FILTERS,
	prefix = "",
}: {
	filters?: readonly ListFilter<T>[];
	prefix?: string;
	/** Undefined while the list loads. */
	rows: readonly T[] | undefined;
	sorts: readonly ListSort<T>[];
	/** Everything of a row that the search reads. */
	textOf: (row: T) => string;
}): { shown: T[]; tools: ListToolsState } {
	const keys = useMemo(
		() => ({ q: `${prefix}q`, show: `${prefix}show`, sort: `${prefix}sort` }),
		[prefix]
	);
	const first = sorts[0]?.value ?? "";
	const defaults = useMemo<Record<string, string>>(
		() => ({ [keys.q]: "", [keys.show]: ALL, [keys.sort]: first }),
		[keys, first]
	);
	const [values, setValues] = useUrlFilters(defaults);
	const [text, setText] = useSearchText(values[keys.q] ?? "", (q) =>
		setValues({ [keys.q]: q })
	);
	const show = values[keys.show] ?? ALL;
	const sort = values[keys.sort] ?? first;
	return {
		shown: applyListTools(
			rows,
			{ q: text, show, sort },
			{ filters, sorts, textOf }
		),
		tools: {
			clear: () => {
				setText("");
				setValues({ [keys.q]: "", [keys.show]: ALL });
			},
			filters: filters.map(({ label, match, value }) => ({
				count: rows.filter(match).length,
				label,
				value,
			})),
			setShow: (value) => setValues({ [keys.show]: value }),
			setSort: (value) => setValues({ [keys.sort]: value }),
			setText,
			show,
			sort,
			sorts: sorts.map(({ label, value }) => ({ label, value })),
			text,
			total: rows.length,
		},
	};
}

/** The search box, filter chips and sort of a list; nothing to do for one row. */
export function ListTools({
	tools,
	label,
	placeholder,
}: {
	/** What the search box is for, e.g. "Search map pools". */
	label: string;
	placeholder: string;
	tools: ListToolsState;
}) {
	if (tools.total < 2 && !tools.text && tools.show === ALL) {
		return null;
	}
	return (
		<FilterBar>
			<SearchField
				label={label}
				onChange={tools.setText}
				placeholder={placeholder}
				value={tools.text}
			/>
			{tools.filters.length > 0 ? (
				<FilterChips
					label={`${label}: filter`}
					onChange={tools.setShow}
					options={[
						{ count: tools.total, label: "All", value: ALL },
						...tools.filters,
					]}
					value={tools.show}
				/>
			) : null}
			{tools.sorts.length > 1 ? (
				<SortSelect
					onChange={tools.setSort}
					options={tools.sorts}
					value={tools.sort}
				/>
			) : null}
		</FilterBar>
	);
}

/** Shown in place of the rows when the search and filter leave none. */
export function NoListMatch({
	tools,
	noun,
}: {
	/** Plural, e.g. "map pools". */
	noun: string;
	tools: Pick<ListToolsState, "clear" | "text">;
}) {
	const text = tools.text.trim();
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-4 text-muted-foreground text-sm">
			<p>
				{text
					? `No ${noun} here match "${text}".`
					: `No ${noun} pass this filter.`}
			</p>
			<Button onClick={tools.clear} size="sm" variant="outline">
				Show all
			</Button>
		</div>
	);
}
