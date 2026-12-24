// The MvM records section of the profile's Statistics tab (#1443): the
// player's best time on each mission, their records first. Nothing renders for
// a player without a ranked time.
import type {
	PlayerMissionTime,
	PlayerMissionTimes,
} from "@hype/contracts/mission-times";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import Link from "next/link";

import { ViewerDate } from "@/components/core/viewer-date";
import { prettyMap } from "@/components/servers/rotation-model";
import {
	MISSION_TIMES_PATH,
	missionTime,
	missionTimesHref,
	teamLabel,
} from "@/components/stats/mission-times";
import { countLabel } from "@/lib/format";

function TimeRow({ time }: { time: PlayerMissionTime }) {
	const { completedAt, extended, id, map, name, record, seconds, x1000 } = time;
	const { stars, teamSize } = time;
	const facts = [
		prettyMap(map),
		x1000 ? "x1000" : null,
		extended ? "Extended upgrades" : null,
		teamSize === undefined ? null : teamLabel(teamSize),
		stars === undefined ? null : countLabel(stars, "star"),
	].filter(Boolean);
	return (
		<li>
			<Link
				className="flex items-center justify-between gap-4 rounded-md bg-tint px-3 py-2 outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring"
				href={missionTimesHref(id, { extended, x1000 })}
				prefetch={false}
			>
				<span className="min-w-0">
					<span className="block truncate font-medium">{name}</span>
					<span className="block text-muted-foreground text-xs">
						{facts.join(", ")}, <ViewerDate at={completedAt} />
					</span>
				</span>
				<span className="shrink-0 text-right">
					<span className="block font-semibold tabular-nums">
						{missionTime(seconds)}
					</span>
					{record ? (
						<span className="block text-brand-text text-xs">Record</span>
					) : null}
				</span>
			</Link>
		</li>
	);
}

/** The MvM records section, or nothing without a time. */
export function ProfileMissions({ data }: { data: PlayerMissionTimes | null }) {
	if (!data || data.items.length === 0) {
		return null;
	}
	const { items, total } = data;
	return (
		<Card size="sm">
			<CardHeader className="flex items-center justify-between gap-4">
				<CardTitle>MvM records</CardTitle>
				<Link
					className="rounded-sm text-muted-foreground text-xs underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
					href={MISSION_TIMES_PATH}
				>
					All missions
				</Link>
			</CardHeader>
			<CardContent>
				<ul className="space-y-2">
					{items.map((time) => (
						<TimeRow
							key={`${time.id}:${time.x1000}:${time.extended}`}
							time={time}
						/>
					))}
				</ul>
				{total > items.length ? (
					<p className="mt-2 text-muted-foreground text-xs">
						{items.length} of {countLabel(total, "mission time")}
					</p>
				) : null}
			</CardContent>
		</Card>
	);
}
