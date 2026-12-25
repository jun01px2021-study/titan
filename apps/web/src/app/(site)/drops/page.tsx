import type { WeeklyDrops } from "@hype/contracts/item-history";
import type { Metadata } from "next";

import {
	parseDropFilters,
	WEEKLY_DROPS_PATH,
} from "@/components/items/drops/drop-text";
import {
	type DropsReads,
	dropsMetadata,
	loadDrops,
} from "@/components/items/drops/drops-data";
import { DropsView } from "@/components/items/drops/drops-view";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGet, apiGetPublicForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

/**
 * Both feed reads are the same for every viewer (private players are masked
 * for everybody, banned players are left out), so they go through the shared
 * data cache (PUBLIC_READS: 5 and 15 seconds). They answer whatever the item
 * history switch says; a 404 from either would be the page's 404.
 */
const READS: DropsReads = { get: apiGetPublicForPage };

interface Props {
	searchParams: Promise<{
		how?: string | string[];
		quality?: string | string[];
	}>;
}

export async function generateMetadata({
	searchParams,
}: Props): Promise<Metadata> {
	// dropsMetadata makes the feed's reads, so a 404 there is this page's 404.
	await dropsMetadata(parseDropFilters(await searchParams), READS);
	return pageMetadata({
		description:
			"Items Titan players found on the TF2 servers in the last 90 days: drops, unboxes, crafts and rewards, today's count by quality and the luckiest servers.",
		path: "/drops",
		title: "Recent drops",
	});
}

/** The signed-in player's drops of this week. The page opens without them too. */
async function weeklyDrops(): Promise<WeeklyDrops | undefined> {
	if (!(await getMe())) {
		return;
	}
	return apiGet<WeeklyDrops>(WEEKLY_DROPS_PATH).catch(() => undefined);
}

/** The drops feed: what players found, newest first, with today's summary. */
export default async function RecentDropsPage({ searchParams }: Props) {
	const filters = parseDropFilters(await searchParams);
	const [{ page, summary }, weekly] = await Promise.all([
		loadDrops(filters, READS),
		weeklyDrops(),
	]);
	return (
		<>
			<JsonLd
				data={breadcrumbList([{ name: "Recent drops", path: "/drops" }])}
			/>
			<DropsView
				page={page}
				served={filters}
				summary={summary}
				weekly={weekly}
			/>
		</>
	);
}
