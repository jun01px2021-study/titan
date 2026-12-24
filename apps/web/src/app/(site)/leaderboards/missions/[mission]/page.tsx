import type { MissionTimesBoard } from "@hype/contracts/mission-times";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { prettyMap } from "@/components/servers/rotation-model";
import { MissionBoard } from "@/components/stats/mission-board";
import { missionTimesHref } from "@/components/stats/mission-times";
import { apiGetPublic } from "@/lib/api";
import { orNotFound } from "@/lib/page-read";
import { type PageSearchParams, paramOf } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

const CHOICES = ["season", "team", "x1000", "extended", "version", "invalid"];

interface Props {
	params: Promise<{ mission: string }>;
	searchParams: Promise<PageSearchParams>;
}

/** The records of the mission in the address, at the chosen filters. */
async function loadBoard(props: Props): Promise<MissionTimesBoard> {
	const search = await props.searchParams;
	const query: Record<string, string> = {};
	try {
		query.mission = decodeURIComponent((await props.params).mission);
	} catch {
		notFound();
	}
	for (const key of CHOICES) {
		const value = paramOf(search, key);
		if (value) {
			query[key] = value;
		}
	}
	return await orNotFound(
		apiGetPublic<MissionTimesBoard>(
			"/api/stats/leaderboards/missions/board",
			query
		)
	);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
	const { mission } = await loadBoard(props);
	return pageMetadata({
		description: `The fastest teams on ${mission.name} (${prettyMap(mission.map)}) on Titan, and the best time of each wave.`,
		// opengraph-image.tsx next to this page draws the mission's card.
		image: null,
		path: missionTimesHref(mission.id),
		title: `${mission.name}: MvM records`,
	});
}

export default async function MissionRecordsPage(props: Props) {
	return <MissionBoard board={await loadBoard(props)} />;
}
