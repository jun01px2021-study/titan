import type { Metadata } from "next";

import {
	CollectionsBrowser,
	type SearchParams,
} from "@/components/workshop/collections-browser";
import { COLLECTIONS_PAGES } from "@/config/workshop-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata(COLLECTIONS_PAGES.all);

export default function CollectionsPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	return <CollectionsBrowser searchParams={searchParams} />;
}
