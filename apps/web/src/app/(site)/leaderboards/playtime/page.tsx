import type { PlaytimeLeaderboard } from "@hype/contracts/stats";
import type { Metadata } from "next";
import { PlaytimePodium } from "@/components/leaderboards/podium/board-podiums";
import { PageHeader } from "@/components/site/page-header";
import { PlaytimeAroundYou } from "@/components/stats/around-you";
import { playtimePeriodOf } from "@/components/stats/period";
import { PeriodSwitch } from "@/components/stats/period-switch";
import { PlaytimeTable } from "@/components/stats/time-and-wealth-tables";
import { apiGetPublic } from "@/lib/api";
import { orNotFound } from "@/lib/page-read";
import { type PageSearchParams, paramOf } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

const BASE = "/leaderboards/playtime";
const API = "/api/stats/leaderboards/playtime";
/** The board is worked out once a minute. */
const REVALIDATE = 60;

interface Props {
	searchParams: Promise<PageSearchParams>;
}

const WHEN = {
	all: { caption: "all time", title: "All time" },
	week: { caption: "this week", title: "This week" },
} as const;

async function load(searchParams: Props["searchParams"]) {
	const period = playtimePeriodOf(paramOf(await searchParams, "period"));
	const data = await orNotFound(
		apiGetPublic<PlaytimeLeaderboard>(
			API,
			{ period },
			{ revalidate: REVALIDATE }
		)
	);
	return { data, period };
}

export async function generateMetadata({
	searchParams,
}: Props): Promise<Metadata> {
	const period = playtimePeriodOf(paramOf(await searchParams, "period"));
	return pageMetadata({
		description: `The players with the most time on Titan servers, ${WHEN[period].caption}.`,
		path: "/leaderboards/playtime",
		title: `Time played: ${WHEN[period].title}`,
	});
}

export default async function PlaytimeLeaderboardPage({ searchParams }: Props) {
	const { data, period } = await load(searchParams);
	const when = WHEN[period].caption;
	return (
		<>
			<PageHeader
				description={`Top 25 players by hours on Titan servers, ${when}. This week is the last 7 days (UTC), today included. In game: !toptime.`}
				title="Time played"
			/>
			<PeriodSwitch basePath={BASE} period={period} />
			<PlaytimePodium rows={data.items} />
			<PlaytimeAroundYou period={period} />
			<PlaytimeTable
				caption={`Time played, ${when}`}
				empty={
					period === "week"
						? "Nobody has played this week yet."
						: "Nobody has played yet."
				}
				rows={data.items}
			/>
		</>
	);
}
