"use client";

import type {
	MissionOlderRun,
	MissionRunWave,
	MissionTimePlayer,
	MissionTimeRow,
	MissionWaveBest,
} from "@hype/contracts/mission-times";
import { StarIcon } from "lucide-react";
import type { ReactNode } from "react";

import { RelativeTime } from "@/components/site/relative-time";
import { countLabel } from "@/lib/format";

import { type Column, DataTable } from "./data-table";
import { rank, useMySteamId } from "./leaderboard-tables";
import {
	isNamed,
	joinedMidway,
	missionTime,
	runColumns,
} from "./mission-times";
import { PlayerCell, SteamName } from "./player-cell";

const DATE = "text-muted-foreground";
const TEAM_CELL =
	"w-full max-sm:min-w-0 max-sm:max-w-0 max-sm:overflow-x-clip pl-4";
/** On a phone these stand under the time instead. */
const WIDE_ONLY = "hidden sm:table-cell";

/**
 * The team at the finish: side by side, one below the other on a phone.
 * Someone who joined midway stays listed, with the waves they played. The
 * column must not wrap: a wrapping one is as wide as its longest name.
 */
function Team({
	me,
	players,
	waves,
}: {
	me: string | null;
	players: MissionTimePlayer[];
	/** Waves of the run; left out for a single wave. */
	waves?: number;
}) {
	const named = players.filter(isNamed);
	const nameless = players.length - named.length;
	return (
		<ul className="flex flex-wrap gap-x-4 gap-y-1 max-sm:flex-col max-sm:flex-nowrap">
			{named.map((member) => {
				const { player, steamId } = member;
				const midway = joinedMidway(member, waves);
				return (
					<li className="min-w-0 sm:max-w-64" key={steamId}>
						<div className="flex min-w-0 items-center gap-2">
							{player ? (
								<PlayerCell player={player} showLevel={false} />
							) : (
								<span className="text-muted-foreground">
									<SteamName name={steamId} steamId={steamId} />
								</span>
							)}
							{me === steamId ? (
								<span className="shrink-0 rounded-full bg-brand px-1.5 py-0.5 font-bold text-[10px] text-brand-foreground uppercase leading-none">
									You
								</span>
							) : null}
						</div>
						{midway ? (
							<span className="block text-muted-foreground text-xs">
								{midway}
							</span>
						) : null}
					</li>
				);
			})}
			{nameless > 0 ? (
				<li className="text-muted-foreground">
					{countLabel(nameless, "unknown player")}
				</li>
			) : null}
		</ul>
	);
}

function Stars({ stars }: { stars: number }) {
	return (
		<span className="inline-flex items-center gap-1">
			{stars}
			<StarIcon aria-hidden className="size-3.5 fill-current text-brand-text" />
			<span className="sr-only">{stars === 1 ? "star" : "stars"}</span>
		</span>
	);
}

/** The waves of a run, opened on demand. */
function RunWaves({ waves }: { waves: MissionRunWave[] }) {
	if (waves.length === 0) {
		return null;
	}
	return (
		<details className="mt-1">
			<summary className="w-fit cursor-pointer rounded-sm py-1 text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
				{countLabel(waves.length, "wave")}
			</summary>
			<ol className="mt-1 mb-2 grid max-w-xl grid-cols-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-2 lg:grid-cols-3">
				{waves.map(({ seconds, stars, wave }) => (
					<li className="flex items-center gap-3" key={wave}>
						<span className="text-muted-foreground">Wave {wave}</span>
						<span className="ml-auto font-semibold">
							{missionTime(seconds)}
						</span>
						{stars === undefined ? null : <Stars stars={stars} />}
					</li>
				))}
			</ol>
		</details>
	);
}

/** The time, and on a phone what has no column of its own there. */
function TimeCell({
	children,
	completedAt,
	seconds,
}: {
	children?: ReactNode;
	completedAt: string;
	seconds: number;
}) {
	return (
		<>
			<span className="font-semibold tabular-nums">{missionTime(seconds)}</span>
			<span className="block text-xs sm:hidden">
				{children}
				<RelativeTime className={DATE} date={completedAt} withTitle />
			</span>
		</>
	);
}

const dateColumn = <T extends { completedAt: string }>(): Column<T> => ({
	align: "right",
	cell: (r) => <RelativeTime className={DATE} date={r.completedAt} withTitle />,
	className: WIDE_ONLY,
	header: "Date",
	id: "date",
	sort: (r) => r.completedAt,
});

const starsColumn = <T extends { stars?: number }>(): Column<T> => ({
	align: "right",
	cell: ({ stars }) => (stars === undefined ? null : <Stars stars={stars} />),
	className: WIDE_ONLY,
	header: "Stars",
	id: "stars",
	sort: (r) => r.stars ?? null,
});

const lostColumn: Column<MissionTimeRow> = {
	align: "right",
	cell: (r) => r.lostTries,
	className: WIDE_ONLY,
	header: "Lost tries",
	id: "lost",
	sort: (r) => r.lostTries,
};

const gradeColumn: Column<MissionTimeRow> = {
	align: "center",
	cell: ({ creditGrade }) =>
		creditGrade === undefined ? null : <b>{creditGrade}</b>,
	className: WIDE_ONLY,
	header: "Credits",
	id: "grade",
};

/** The fastest teams on a mission. Extra columns show once runs have them. */
export function MissionTimesTable({
	caption,
	empty,
	rows,
}: {
	caption: string;
	empty: string;
	rows: MissionTimeRow[];
}) {
	const me = useMySteamId();
	const has = runColumns(rows);
	const columns: Column<MissionTimeRow>[] = [
		{ ...rank<MissionTimeRow>(), className: "w-8 max-sm:align-top" },
		{
			align: "right",
			cell: ({ completedAt, creditGrade, lostTries, seconds, stars }) => (
				<TimeCell completedAt={completedAt} seconds={seconds}>
					{lostTries > 0 ? (
						<span className="block text-muted-foreground">
							{lostTries} lost {lostTries === 1 ? "try" : "tries"}
						</span>
					) : null}
					{stars === undefined ? null : (
						<span className="block">
							<Stars stars={stars} />
						</span>
					)}
					{creditGrade === undefined ? null : (
						<span className="block">Credits {creditGrade}</span>
					)}
				</TimeCell>
			),
			className: "w-px max-sm:align-top",
			header: "Time",
			id: "time",
			sort: (r) => r.seconds,
		},
		...(has.lostTries ? [lostColumn] : []),
		...(has.stars ? [starsColumn<MissionTimeRow>()] : []),
		...(has.creditGrade ? [gradeColumn] : []),
		{
			cell: (r) => (
				<>
					<Team me={me} players={r.players} waves={r.waves} />
					<RunWaves waves={r.waveTimes} />
				</>
			),
			className: TEAM_CELL,
			header: "Players",
			id: "players",
		},
		dateColumn<MissionTimeRow>(),
	];
	return (
		<DataTable
			caption={caption}
			columns={columns}
			defaultSort={{ desc: false, id: "rank" }}
			empty={empty}
			noun="teams"
			pageSize={25}
			rowClassName={(r) =>
				me && r.players.some((p) => p.steamId === me)
					? "[&>td]:bg-brand/15"
					: undefined
			}
			rowKey={(r) => String(r.rank)}
			rows={rows}
		/>
	);
}

/** Runs from before the ranked rules, fastest first, without a rank. */
export function MissionOlderTable({
	caption,
	rows,
}: {
	caption: string;
	rows: MissionOlderRun[];
}) {
	const me = useMySteamId();
	const columns: Column<MissionOlderRun>[] = [
		{
			align: "right",
			cell: (r) => <TimeCell completedAt={r.completedAt} seconds={r.seconds} />,
			className: "w-px max-sm:align-top",
			header: "Time",
			id: "time",
			sort: (r) => r.seconds,
		},
		{
			cell: (r) => <Team me={me} players={r.players} />,
			className: TEAM_CELL,
			header: "Players",
			id: "players",
		},
		dateColumn<MissionOlderRun>(),
	];
	return (
		<DataTable
			caption={caption}
			columns={columns}
			defaultSort={{ desc: false, id: "time" }}
			noun="teams"
			rowKey={(r) => r.players.map((player) => player.steamId).join()}
			rows={rows}
		/>
	);
}

/** The best time of each wave of a mission. */
export function MissionWavesTable({
	caption,
	rows,
}: {
	caption: string;
	rows: MissionWaveBest[];
}) {
	const me = useMySteamId();
	const columns: Column<MissionWaveBest>[] = [
		{
			cell: (r) => r.wave,
			className: "w-8 pl-4 max-sm:align-top",
			header: "Wave",
			id: "wave",
			sort: (r) => r.wave,
		},
		{
			align: "right",
			cell: ({ completedAt, seconds, stars }) => (
				<TimeCell completedAt={completedAt} seconds={seconds}>
					{stars === undefined ? null : (
						<span className="block">
							<Stars stars={stars} />
						</span>
					)}
				</TimeCell>
			),
			className: "w-px max-sm:align-top",
			header: "Time",
			id: "time",
			sort: (r) => r.seconds,
		},
		...(rows.some((r) => r.stars !== undefined)
			? [starsColumn<MissionWaveBest>()]
			: []),
		{
			cell: (r) => <Team me={me} players={r.players} />,
			className: TEAM_CELL,
			header: "Players",
			id: "players",
		},
		dateColumn<MissionWaveBest>(),
	];
	return (
		<DataTable
			caption={caption}
			columns={columns}
			defaultSort={{ desc: false, id: "wave" }}
			noun="waves"
			rowKey={(r) => String(r.wave)}
			rows={rows}
		/>
	);
}
