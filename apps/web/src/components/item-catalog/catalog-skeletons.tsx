import { SampleSkeleton } from "@/components/site/skullet";

import { CatalogBrowser } from "./catalog-browser";
import { CatalogItemView } from "./item-detail";
import {
	SAMPLE_CATALOG_DETAIL,
	SAMPLE_CATALOG_PAGE,
	SAMPLE_CATALOG_STATE,
} from "./samples";

const SAMPLE_DATA = { ok: true as const, page: SAMPLE_CATALOG_PAGE };

/**
 * The catalog grid while it loads: the real toolbar and tiles drawn from
 * layout samples under Skullet's bones (the samples never show).
 */
export function CatalogListSkeleton() {
	return (
		<SampleSkeleton id="item-catalog" label="Loading the item catalog">
			<CatalogBrowser data={SAMPLE_DATA} state={SAMPLE_CATALOG_STATE} />
		</SampleSkeleton>
	);
}

/** An item page while it loads, drawn the same way. */
export function CatalogItemSkeleton() {
	return (
		<SampleSkeleton id="item-catalog-item" label="Loading the item">
			<CatalogItemView detail={SAMPLE_CATALOG_DETAIL} />
		</SampleSkeleton>
	);
}
