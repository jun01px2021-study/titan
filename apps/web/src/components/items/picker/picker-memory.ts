// What an item picker keeps for the next visit (#1623): the sort and the
// filters, one entry per picker. Never the search and never the picks.
import { defineList, flag, oneOf, word } from "@hype/ui/lib/list-memory";

import {
	EMPTY_QUERY,
	type PickerQuery,
	type PickerSort,
	SORT_LABELS,
} from "./model";

export type KeptQuery = Omit<PickerQuery, "pickedOnly" | "search">;

const SORTS = Object.keys(SORT_LABELS) as PickerSort[];

/** The choices saved before the shared list memory, as its texts. */
function keptBefore(raw: string | null): Record<string, string> {
	const kept: unknown = JSON.parse(raw ?? "{}");
	return Object.fromEntries(
		Object.entries(new Object(kept)).map(([name, value]) => [
			name,
			typeof value === "boolean" ? String(Number(value)) : String(value),
		])
	);
}

export const pickerList = (
	name: string,
	defaultSort: PickerSort = EMPTY_QUERY.sort
) =>
	defineList<KeptQuery>(
		name,
		{
			cls: word(),
			paintedOnly: flag(),
			quality: word(),
			shinyOnly: flag(),
			sort: oneOf(SORTS, defaultSort),
			tradableOnly: flag(),
			type: word(),
			unusualOnly: flag(),
		},
		{ old: (store) => keptBefore(store.getItem(`titan.picker.${name}`)) }
	);
