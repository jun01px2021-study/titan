// Where a mark shows whose page has no row of its own (#1869): on the nearest
// row above it. The menus leave out palette-only pages (the Daily contracts
// tab, the Advent calendar out of season), and a mark there reached nobody.
import { moreNavGroups } from "./nav";
import { NAV_ENTRIES } from "./nav-places";
import type { NavChild, NavEntry } from "./nav-types";

/** Pages with no row above them in any menu: the section they belong to. */
const BELONGS: Record<string, string> = {
	"/dailies": "/contracts",
};

/** Every page with a row, and the row above each page that has none. */
function readRows(entries: readonly NavEntry[]) {
	const rows = new Set<string>();
	const above = new Map(Object.entries(BELONGS));
	const walk = (pages: readonly NavChild[], row: string) => {
		for (const page of pages) {
			if (page.paletteOnly) {
				above.set(page.href, row);
			} else {
				rows.add(page.href);
			}
			walk(page.pages ?? [], page.paletteOnly ? row : page.href);
		}
	};
	for (const entry of entries) {
		rows.add(entry.href);
		walk(entry.children ?? [], entry.href);
	}
	return { above, rows };
}

const { above, rows } = readRows([
	...NAV_ENTRIES.values(),
	...moreNavGroups.flatMap((group) => group.items),
]);

/** Whether the menus have a row for this page. */
export const hasRow = (href: string): boolean => rows.has(href);

/** The page whose row carries the mark of `href`: its own, or the one above. */
export function placeOfMark(href: string): string {
	let place = href;
	while (place && !rows.has(place)) {
		const row = above.get(place);
		if (row) {
			return row;
		}
		place = place.slice(0, place.lastIndexOf("/"));
	}
	return place || href;
}
