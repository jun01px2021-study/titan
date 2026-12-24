// What can come out of the collection book again (#1821). Pure: tested in
// take-out-model.test.ts.
import type {
	CollectionItem,
	CollectionSection,
} from "@hype/contracts/inventory";

import { bookSections } from "./collection-filter";

/** A slotted item whose copy is kept, so it can be taken out. */
export type KeptItem = CollectionItem & { slotId: string };

const isKept = (item: CollectionItem): item is KeptItem => Boolean(item.slotId);

export const canTakeOut = (sections: readonly CollectionSection[]): boolean =>
	sections.some(({ items }) => items.some(isKept));

export interface KeptGroup {
	items: KeptItem[];
	key: string;
	title: string;
}

/** The kept items that pass the search, under the first section they fill. */
export function keptGroups(
	sections: readonly CollectionSection[],
	search: string
): KeptGroup[] {
	const seen = new Set<string>();
	const found = bookSections(sections, {
		quality: "",
		search,
		section: "",
		sort: "given",
		state: "owned",
	});
	return found.flatMap(({ items, section: { key, title } }) => {
		const own = items.filter(isKept).filter(({ slotId }) => !seen.has(slotId));
		for (const { slotId } of own) {
			seen.add(slotId);
		}
		return own.length > 0 ? [{ items: own, key, title }] : [];
	});
}
