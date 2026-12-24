import type { MissionTimesList } from "@hype/contracts/mission-times";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { docsUrl } from "@/components/core/docs-link";
import { prettyMap } from "@/components/servers/rotation-model";
import { BackLink } from "@/components/site/back-link";
import { PageHeader } from "@/components/site/page-header";
import { MissionCards, MissionMaps } from "@/components/stats/mission-cards";
import { MissionHeading } from "@/components/stats/mission-heading";
import { MissionPages } from "@/components/stats/mission-pages";
import { MissionServers } from "@/components/stats/mission-servers";
import {
	MISSION_TIMES_PATH,
	missionMapHref,
} from "@/components/stats/mission-times";
import { apiGetPublic } from "@/lib/api";
import { orNotFound } from "@/lib/page-read";
import { type PageSearchParams, paramOf } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

const API = "/api/stats/leaderboards/missions";
const TITLE = "MvM records";

interface Props {
	searchParams: Promise<PageSearchParams>;
}

const loadList = (map: string) =>
	orNotFound(apiGetPublic<MissionTimesList>(API, map ? { map } : {}));

export async function generateMetadata({
	searchParams,
}: Props): Promise<Metadata> {
	const map = paramOf(await searchParams, "map");
	if (map) {
		return pageMetadata({
			description: `The MvM missions of ${prettyMap(map)} on Titan with their best times.`,
			path: missionMapHref(map),
			title: `${prettyMap(map)}: ${TITLE}`,
		});
	}
	return pageMetadata({
		description:
			"The fastest teams on every MvM mission played on Titan, and the best time of each wave.",
		path: MISSION_TIMES_PATH,
		title: TITLE,
	});
}

/** The missions of one map: what `!times` opens. */
async function MapMissions({ map }: { map: string }) {
	const { items } = await loadList(map);
	return (
		<>
			<BackLink href={MISSION_TIMES_PATH}>All maps</BackLink>
			<PageHeader
				description="Pick a mission for its fastest teams and the best time of each wave."
				title={prettyMap(map)}
			/>
			<div className="space-y-8">
				{items.length > 0 ? (
					<MissionCards missions={items} />
				) : (
					<p className="rounded-lg bg-muted/60 px-4 py-8 text-center text-muted-foreground text-sm">
						No MvM mission on this map.
					</p>
				)}
				<MissionServers map={map} />
			</div>
		</>
	);
}

async function Overview() {
	const { items, maps } = await loadList("");
	return (
		<>
			<PageHeader
				description={
					<>
						The fastest teams on every MvM mission, solo or together, and the
						best time of each wave.{" "}
						<Link
							className="underline underline-offset-2"
							href={docsUrl("community/leaderboards") as Route}
						>
							Which runs count
						</Link>
					</>
				}
				title={TITLE}
			/>
			<MissionPages shown="missions" />
			<div className="space-y-8">
				{items.length > 0 ? (
					<section aria-labelledby="missions-timed">
						<MissionHeading id="missions-timed">
							Missions with times
						</MissionHeading>
						<MissionCards missions={items} withMap />
					</section>
				) : (
					<p className="rounded-lg bg-muted/60 px-4 py-8 text-center text-muted-foreground text-sm">
						No ranked run yet. Finish a mission to set the first time.
					</p>
				)}
				<section aria-labelledby="missions-maps">
					<MissionHeading id="missions-maps">All maps</MissionHeading>
					<MissionMaps maps={maps} />
				</section>
			</div>
		</>
	);
}

export default async function MvmRecordsPage({ searchParams }: Props) {
	const map = paramOf(await searchParams, "map");
	return map ? <MapMissions map={map} /> : <Overview />;
}
