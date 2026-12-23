// One search over a list of names and the mission's own (#1618).

import {
	type SearchIndex,
	searchIndex,
} from "@hype/contracts/mvm/catalog/search";

import type { NameEntry } from "./entry";

export type NameIndex = SearchIndex<NameEntry>;

export const indexNames = (entries: readonly NameEntry[]): NameIndex =>
	searchIndex(entries, ({ label, means, name }) => ({ label, means, name }));

/** The list with the mission's names marked, those it does not have added. */
export function withOwn(
	list: NameIndex | undefined,
	own: readonly NameEntry[]
): NameIndex {
	if (!list) {
		return indexNames(own);
	}
	const mine = new Map(own.map((entry) => [entry.name.toLowerCase(), entry]));
	const entries = list.entries.map((entry) => {
		const known = mine.delete(entry.item.name.toLowerCase());
		return known ? { ...entry, item: { ...entry.item, own: true } } : entry;
	});
	const added = indexNames([...mine.values()]);
	return {
		entries: [...added.entries, ...entries],
		words: new Set([...added.words, ...list.words]),
	};
}
