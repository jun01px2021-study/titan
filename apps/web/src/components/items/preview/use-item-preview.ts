"use client";

// Which in-game preview an item gets, apart from the preview itself
// (ItemPreview): places that only need the Preview button read this and load
// the preview when it opens.
import { useQuery } from "@tanstack/react-query";

import { itemSound } from "@/lib/item-sounds";

import { CATALOG_STALE_MS, catalogItemKey, fetchCatalogItem } from "./catalog";
import {
	type ItemPreviewKind,
	itemPreviewKind,
	typeMayPreview,
} from "./item-preview-kind";
import { mergeCatalog, needsCatalog, type PreviewItem } from "./preview-data";
import { useMissingSound } from "./use-missing-sound";

/**
 * The item with the fields its place did not have read from the catalog.
 * `filling` while the first answer is on its way; a failed one ends it.
 */
export function useCatalogFill(
	item: PreviewItem,
	enabled = true
): { filling: boolean; item: PreviewItem } {
	const itemId = item.itemId ?? "";
	const { data, failureCount, isLoading } = useQuery({
		enabled: enabled && needsCatalog(item),
		queryFn: () => fetchCatalogItem(itemId),
		queryKey: catalogItemKey(itemId),
		staleTime: CATALOG_STALE_MS,
	});
	return {
		filling: isLoading && failureCount === 0,
		item: mergeCatalog(item, data),
	};
}

/** The filled item and which preview it gets ("none": no Preview button). */
export function useItemPreview(given: PreviewItem): {
	item: PreviewItem;
	kind: ItemPreviewKind;
} {
	// Only an item that can preview needs its function from the catalog.
	const { item } = useCatalogFill(
		given,
		Boolean(given.unusual) || typeMayPreview(given.type)
	);
	const missing = useMissingSound(itemSound(item.type, item.function));
	return { item, kind: item.tf2 || missing ? "none" : itemPreviewKind(item) };
}
