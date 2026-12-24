import type { MissionRunDetail } from "@hype/contracts/mission-runs";
import type { Metadata } from "next";

import { prettyMap } from "@/components/servers/rotation-model";
import { MissionRun } from "@/components/stats/mission-run";
import { missionRunHref } from "@/components/stats/mission-runs";
import { apiGetPublicForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

interface Props {
	params: Promise<{ id: string }>;
}

const loadRun = async ({ params }: Props) =>
	apiGetPublicForPage<MissionRunDetail>(
		`/api/stats/leaderboards/missions/runs/${encodeURIComponent((await params).id)}`
	);

export async function generateMetadata(props: Props): Promise<Metadata> {
	const { id, mission } = await loadRun(props);
	return pageMetadata({
		description: `A finished run of ${mission.name} (${prettyMap(mission.map)}) on Titan: its waves, its players and what they did.`,
		// opengraph-image.tsx next to this page draws the run's card.
		image: null,
		path: missionRunHref(id),
		title: `${mission.name}: MvM run`,
	});
}

export default async function MissionRunPage(props: Props) {
	return <MissionRun run={await loadRun(props)} />;
}
