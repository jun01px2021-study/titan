// What the page shows between a "seen" click and the server's next answer
// (#226): the marks off the loaded tiles, and the count of new items.
import type { InventoryPage } from "./types";

interface LoadedPages {
	pages: InventoryPage[];
}

/** The loaded pages without the "new" mark of one copy (`null`: of all). */
export function seenPages<T extends LoadedPages>(
	data: T | undefined,
	id: string | null
): T | undefined {
	if (!Array.isArray(data?.pages)) {
		return data;
	}
	return {
		...data,
		pages: data.pages.map((page) => ({
			...page,
			items: page.items.map((row) =>
				row.unseen && (id === null || row.id === id)
					? { ...row, unseen: false }
					: row
			),
		})),
	};
}

/** The count after the server cleared `updated` marks. */
export const seenCount = (count: number | undefined, updated: number) =>
	Math.max(0, (count ?? 0) - updated);
