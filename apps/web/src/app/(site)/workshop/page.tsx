import type { Metadata } from "next";

import {
	type SearchParams,
	WorkshopBrowser,
} from "@/components/workshop/workshop-browser";
import { WORKSHOP_PAGES } from "@/config/workshop-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata(WORKSHOP_PAGES.all);

export default function WorkshopPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	return <WorkshopBrowser searchParams={searchParams} />;
}
