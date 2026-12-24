"use client";

import type { MyMissionStars } from "@hype/contracts/mission-stars";
import {
	type MissionBestStars,
	type MissionTimeMap,
	type MissionTimeMission,
	openingGroup,
} from "@hype/contracts/mission-times";
import { MISSION_TIER_LABELS } from "@hype/contracts/staff-map-pools";
import { Input } from "@hype/ui/components/input";
import { useQuery } from "@tanstack/react-query";
import { SearchIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useMemo, useState } from "react";

import { MapPicture } from "@/components/servers/map-picture";
import { prettyMap } from "@/components/servers/rotation-model";
import { RevealEnd, useReveal } from "@/components/site/reveal-end";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { countLabel } from "@/lib/format";

import { Stars } from "./mission-team";
import {
	bestTime,
	missionMapHref,
	missionTimesHref,
	mostStars,
} from "./mission-times";

/** Maps shown at first, and with each step. */
const MAPS = 24;
const GRID = "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4";

/** A map's picture with a link over the whole card. */
function Card({
	children,
	href,
	map,
	title,
}: {
	children: ReactNode;
	href: Route;
	map: string;
	title: string;
}) {
	return (
		<article className="relative flex w-full flex-col overflow-hidden rounded-xl bg-card transition-colors hover:bg-tint-strong has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring">
			<MapPicture className="aspect-[16/10] w-full" map={map} />
			<div className="min-w-0 space-y-1 p-3 sm:p-4">
				<h3 className="break-words font-display font-extrabold text-[15px] uppercase leading-tight sm:text-lg">
					<Link
						className="outline-none after:absolute after:inset-0 focus-visible:underline"
						href={href}
					>
						{title}
					</Link>
				</h3>
				{children}
			</div>
		</article>
	);
}

/** The viewer's most stars by mission; empty when signed out or not read yet. */
function useMyStars(): ReadonlyMap<string, MissionBestStars> {
	const me = useMe();
	const { data } = useQuery({
		enabled: Boolean(me.data),
		queryFn: () =>
			api.get<MyMissionStars>("/api/stats/leaderboards/missions/mine"),
		queryKey: ["stats", "leaderboards", "missions", "mine"],
		staleTime: 60_000,
	});
	return useMemo(
		() => new Map(data?.items.map(({ id, stars }) => [id, stars])),
		[data]
	);
}

/** The most stars so far, and the viewer's own. */
function CardStars({
	mine,
	mission,
}: {
	mine: MissionBestStars | undefined;
	mission: MissionTimeMission;
}) {
	const opening = openingGroup(mission);
	const most = mostStars(mission.stars, opening);
	if (!most) {
		return null;
	}
	const own = mostStars(mine, opening);
	return (
		<p className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground text-xs">
			<b className="text-foreground text-sm">
				<Stars stars={most.stars} />
			</b>
			<span>
				best
				{most.group === opening ? "" : ` (${most.group.label.toLowerCase()})`}
				{own ? "," : ""}
			</span>
			{own ? (
				<>
					<span>yours</span>
					<b className="text-foreground text-sm">
						<Stars stars={own.stars} />
					</b>
				</>
			) : null}
		</p>
	);
}

/** Missions with their best time. On a map's page the map is left out. */
export function MissionCards({
	missions,
	withMap = false,
}: {
	missions: MissionTimeMission[];
	withMap?: boolean;
}) {
	const reveal = useReveal(missions.length, MAPS);
	const mine = useMyStars();
	return (
		<div className="space-y-4">
			<ul className={GRID}>
				{missions.slice(0, reveal.shown).map((mission) => {
					const best = bestTime(mission);
					const facts = [
						withMap ? prettyMap(mission.map) : null,
						mission.tier === "other" ? null : MISSION_TIER_LABELS[mission.tier],
						mission.waves === null ? null : countLabel(mission.waves, "wave"),
					].filter(Boolean);
					return (
						<li className="flex" key={mission.id}>
							<Card
								href={missionTimesHref(mission.id)}
								map={mission.map}
								title={mission.name}
							>
								<p className="text-muted-foreground text-xs">
									{facts.join(", ")}
								</p>
								{best ? (
									<p className="text-sm">
										<b className="tabular-nums">{best}</b>{" "}
										<span className="text-muted-foreground text-xs">
											best of {countLabel(mission.runs, "run")}
										</span>
									</p>
								) : (
									<p className="text-muted-foreground text-sm">No time yet</p>
								)}
								<CardStars mine={mine.get(mission.id)} mission={mission} />
							</Card>
						</li>
					);
				})}
			</ul>
			<RevealEnd noun="missions" reveal={reveal} />
		</div>
	);
}

/** Every map with missions, found by its name. */
export function MissionMaps({ maps }: { maps: MissionTimeMap[] }) {
	const [query, setQuery] = useState("");
	const wanted = query.trim().toLowerCase();
	const found = wanted
		? maps.filter(
				({ map }) =>
					map.includes(wanted) || prettyMap(map).toLowerCase().includes(wanted)
			)
		: maps;
	const reveal = useReveal(found.length, MAPS, wanted);
	return (
		<div className="space-y-4">
			<div className="relative sm:max-w-xs">
				<SearchIcon
					aria-hidden
					className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<Input
					aria-label="Find a map"
					className="pl-9"
					onChange={(event) => setQuery(event.target.value)}
					placeholder="Find a map"
					type="search"
					value={query}
				/>
			</div>
			<p className="sr-only" role="status">
				{countLabel(found.length, "map")}
			</p>
			{found.length === 0 ? (
				<p className="rounded-lg bg-muted/60 px-4 py-8 text-center text-muted-foreground text-sm">
					No map with that name has missions.
				</p>
			) : (
				<ul className={GRID}>
					{found.slice(0, reveal.shown).map(({ map, missions, timed }) => (
						<li className="flex" key={map}>
							<Card href={missionMapHref(map)} map={map} title={prettyMap(map)}>
								<p className="text-muted-foreground text-xs">
									{countLabel(missions, "mission")}
									{timed > 0 ? `, ${timed} with times` : ""}
								</p>
							</Card>
						</li>
					))}
				</ul>
			)}
			<RevealEnd noun="maps" reveal={reveal} />
		</div>
	);
}
