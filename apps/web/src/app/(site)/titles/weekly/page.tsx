import type { Metadata } from "next";

import { TitlesPage } from "@/components/titles/titles-page";
import { TITLES_PAGES } from "@/config/titles-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata(TITLES_PAGES.weekly);

export default function WeeklyTitlesRoute() {
	return <TitlesPage tab="weekly" />;
}
