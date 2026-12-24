import {
	MISSION_TIME_GROUPS,
	type MissionTimeGroup,
	type MissionTimesBoard,
	missionTimeGroup,
	openingGroup,
} from "@hype/contracts/mission-times";
import { MISSION_TIER_LABELS } from "@hype/contracts/staff-map-pools";
import Link from "next/link";

import { MapPicture } from "@/components/servers/map-picture";
import { mapHref, prettyMap } from "@/components/servers/rotation-model";
import { BackLink } from "@/components/site/back-link";
import { PageHeader } from "@/components/site/page-header";
import {
	RememberedList,
	RememberedReset,
} from "@/components/site/remembered-list";
import { countLabel } from "@/lib/format";

import { ScopeChip } from "./board-scope-bar";
import { MissionHeading } from "./mission-heading";
import { LinkSelect } from "./mission-select";
import { MissionServers } from "./mission-servers";
import {
	bestTime,
	type MissionChoice,
	missionMapHref,
	missionTimesHref,
	teamLabel,
} from "./mission-times";
import {
	MissionOlderTable,
	MissionTimesTable,
	MissionWavesTable,
} from "./mission-times-table";

const CHIPS = "page-bleed flex gap-1.5 overflow-x-auto py-1";

/** What a group's runs are called after the mission's name. */
const GROUP_NOTES: Record<MissionTimeGroup["best"], string> = {
	bestSeconds: "",
	extendedBestSeconds: " with the extended upgrades",
	extendedX1000BestSeconds: " at x1000 with the extended upgrades",
	x1000BestSeconds: " at x1000",
};

/**
 * Mission, difficulty, team size and season. Every choice is an address, so
 * a board can be shared; the other choices stay. The difficulty the page
 * opens with is left out of it. Only difficulties with a time are offered.
 */
function Choices({ board }: { board: MissionTimesBoard }) {
	const { mission, missions, season, seasons, team, teams } = board;
	const shown = missionTimeGroup(board.x1000, board.extended);
	const opening = openingGroup(mission);
	const href = (
		change: Pick<MissionChoice, "season" | "team">,
		group: MissionTimeGroup = shown
	) =>
		missionTimesHref(mission.id, {
			season,
			team,
			...change,
			...(group === opening
				? {}
				: { extended: group.extended, x1000: group.x1000 }),
		});
	const groups = MISSION_TIME_GROUPS.filter(
		(group) =>
			group.best === "bestSeconds" ||
			group === shown ||
			typeof mission[group.best] === "number"
	);
	const sizes = [...new Set([...teams, ...(team === null ? [] : [team])])].sort(
		(a, b) => a - b
	);
	return (
		<div className="mb-6 space-y-2">
			<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
				{missions.length > 1 ? (
					<LinkSelect
						label="Mission"
						options={missions.map((other) => {
							const best = bestTime(other);
							return {
								label: best ? `${other.name}, ${best}` : other.name,
								value: missionTimesHref(other.id),
							};
						})}
						value={missionTimesHref(mission.id)}
					/>
				) : null}
				{seasons.length > 0 ? (
					<LinkSelect
						label="Season"
						options={[
							{ label: "All time", value: href({ season: null }) },
							...seasons.map(({ name, number }) => ({
								label: name || `Season ${number}`,
								value: href({ season: number }),
							})),
						]}
						value={href({})}
					/>
				) : null}
				<RememberedReset />
			</div>
			{groups.length > 1 ? (
				<nav aria-label="Difficulty" className={CHIPS}>
					{groups.map((group) => (
						<ScopeChip
							active={group === shown}
							href={href({ team: null }, group)}
							key={group.best}
						>
							{group.label}
						</ScopeChip>
					))}
				</nav>
			) : null}
			{sizes.length > 0 ? (
				<nav aria-label="Team size" className={CHIPS}>
					<ScopeChip active={team === null} href={href({ team: null })}>
						Any team size
					</ScopeChip>
					{sizes.map((size) => (
						<ScopeChip
							active={size === team}
							href={href({ team: size })}
							key={size}
						>
							{teamLabel(size)}
						</ScopeChip>
					))}
				</nav>
			) : null}
		</div>
	);
}

/** The records of one mission: the fastest teams, then the best of each wave. */
export function MissionBoard({ board }: { board: MissionTimesBoard }) {
	const { extended, items, mission, older, season, team, waves, x1000 } = board;
	const group = missionTimeGroup(x1000, extended);
	const choice = `${mission.id}:${group.best}:${team}:${season}`;
	const map = prettyMap(mission.map);
	const name = `${mission.name}${GROUP_NOTES[group.best]}`;
	const facts = [
		mission.tier === "other" ? null : MISSION_TIER_LABELS[mission.tier],
		mission.waves === null ? null : countLabel(mission.waves, "wave"),
	].filter(Boolean);
	const narrowed = season !== null || team !== null;
	return (
		<>
			<BackLink href={missionMapHref(mission.map)}>{map} missions</BackLink>
			<div className="flex flex-col gap-x-5 sm:flex-row">
				<MapPicture
					className="mb-4 aspect-[16/10] w-full rounded-xl sm:w-56"
					map={mission.map}
				/>
				<PageHeader
					className="sm:items-start"
					description={
						<>
							On{" "}
							<Link
								className="font-medium text-foreground underline underline-offset-2"
								href={mapHref(mission.map)}
							>
								{map}
							</Link>
							{facts.length > 0 ? `, ${facts.join(", ")}` : ""}. The time is the
							won waves added up; breaks and lost tries do not count.
						</>
					}
					title={mission.name}
				/>
			</div>
			<RememberedList
				choices="season team x1000 extended"
				key={mission.id}
				name="board-missions"
			>
				<Choices board={board} />
				<div className="space-y-8">
					<section aria-labelledby="mission-teams">
						<MissionHeading id="mission-teams">Fastest teams</MissionHeading>
						<MissionTimesTable
							caption={`Fastest teams on ${name}`}
							empty={
								narrowed
									? "No ranked time with these choices yet."
									: `Nobody has a ranked time on ${name} yet.`
							}
							key={choice}
							rows={items}
						/>
					</section>
					{waves.length > 0 ? (
						<section aria-labelledby="mission-waves">
							<MissionHeading id="mission-waves">
								Best time per wave
							</MissionHeading>
							<MissionWavesTable
								caption={`Best time of each wave of ${name}`}
								key={choice}
								rows={waves}
							/>
						</section>
					) : null}
					{older.length > 0 ? (
						<section aria-labelledby="mission-older">
							<MissionHeading id="mission-older">Older runs</MissionHeading>
							<p className="mb-3 text-muted-foreground text-sm">
								From before the ranked rules, so without a rank. The time is the
								whole run, breaks and lost tries included.
							</p>
							<MissionOlderTable
								caption={`Older runs of ${name}`}
								key={choice}
								rows={older}
							/>
						</section>
					) : null}
					<MissionServers map={mission.map} />
				</div>
			</RememberedList>
		</>
	);
}
