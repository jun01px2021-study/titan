"use client";

import {
	LAUNCHER_FILTERS,
	type LauncherFilter,
	PLAYER_RETURN_DAYS,
	PLAYER_SEGMENTS,
	type PlayerReturn,
	type PlayerSegment,
} from "@hype/contracts/player-return";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { UserCheckIcon } from "lucide-react";

import { QueryState } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { formatUtcDate } from "@/lib/utc";

import { FilterBar, FilterChips } from "../kit/controls";
import { EmptyState } from "../kit/surface";
import { useUrlFilters } from "../kit/use-url-filters";
import { Section, TableSkeleton } from "../shared";
import { SimpleSelect } from "../simple-select";
import { ArrivalsChart } from "./chart";
import { DaysTable } from "./days";
import { ReferralWeeks } from "./referrals";
import { LoadingPanels, PathPanels } from "./summary";
import { SEGMENT_LABELS } from "./totals";

const PATH = "/api/admin/retention";
const ALL = "all";

const FILTERS = {
	days: String(PLAYER_RETURN_DAYS[0]),
	launcher: ALL,
	map: ALL,
	mode: ALL,
	players: PLAYER_SEGMENTS[0] as string,
	server: ALL,
};

const DAYS = PLAYER_RETURN_DAYS.map((days) => ({
	label: `${days} days`,
	value: String(days),
}));

const LAUNCHER_LABELS: Record<LauncherFilter, string> = {
	no: "Without the launcher",
	unknown: "Launcher not recorded",
	yes: "With the launcher",
};
const LAUNCHER = [
	{ label: "Launcher or not", value: ALL },
	...LAUNCHER_FILTERS.map((value) => ({
		label: LAUNCHER_LABELS[value],
		value: value as string,
	})),
];
const SEGMENTS = PLAYER_SEGMENTS.map((value) => ({
	label: SEGMENT_LABELS[value],
	value,
}));

interface Option {
	label: string;
	value: string;
}

/** The choices, with one from the address that these days do not have. */
const withPicked = (options: Option[], value: string, label: string) =>
	value === ALL || options.some((option) => option.value === value)
		? options
		: [...options, { label, value }];

const named = (names: readonly string[]): Option[] =>
	names.map((name) => ({ label: name, value: name }));

function Numbers({
	data,
	onSegment,
	segment,
}: {
	data: PlayerReturn;
	onSegment: (segment: PlayerSegment) => void;
	segment: PlayerSegment;
}) {
	if (data.days.length === 0) {
		return (
			<EmptyState
				hint="Each night counts the days that are over."
				icon={UserCheckIcon}
				title="No day counted yet"
			/>
		);
	}
	return (
		<div className="space-y-8">
			<Section
				description="Got in: at least 1 minute on a team or watching. Got in and played 10 minutes are measured against everyone who connected. Back means played again on a later day, measured against those who got in, on days that are over."
				title="The path of a player"
			>
				<PathPanels data={data} />
			</Section>
			<Section
				actions={
					<FilterChips
						label="Players"
						onChange={onSegment}
						options={SEGMENTS}
						value={segment}
					/>
				}
				description="A group under 20 players shows its count and no percent. So far: the days to come back are not over."
				title="Per day"
			>
				<ArrivalsChart days={data.days} segment={segment} />
				<DaysTable days={data.days} key={segment} segment={segment} />
			</Section>
			<Section
				description="Joins, not players. Recorded from the day the game servers began to send it, so earlier days have none."
				title="Joining"
			>
				<LoadingPanels loading={data.loading} />
			</Section>
			<Section
				description="Players who joined with a friend's link, by the week they joined. The server, mode, map and launcher filters do not change these."
				title="Referrals per week"
			>
				<ReferralWeeks weeks={data.referrals} />
			</Section>
		</div>
	);
}

/** /admin/retention: the filters and the saved totals. */
export function PlayerReturnManager() {
	const [filters, setFilters] = useUrlFilters(FILTERS);
	const days = DAYS.some(({ value }) => value === filters.days)
		? filters.days
		: FILTERS.days;
	const segment: PlayerSegment =
		filters.players === "returning" ? "returning" : "new";
	const picked = (value: string) => (value === ALL ? undefined : value);
	const params = {
		days,
		launcher: LAUNCHER.some(({ value }) => value === filters.launcher)
			? picked(filters.launcher)
			: undefined,
		map: picked(filters.map),
		mode: picked(filters.mode),
		server: picked(filters.server),
	};
	const query = useQuery({
		placeholderData: keepPreviousData,
		queryFn: () => api.get<PlayerReturn>(PATH, params),
		queryKey: ["admin", "retention", params],
	});
	const { data } = query;
	const servers = (data?.options.servers ?? []).map(({ id, name }) => ({
		label: name,
		value: id,
	}));
	return (
		<div className="space-y-5">
			<FilterBar>
				<FilterChips
					label="Time range"
					onChange={(value) => setFilters({ days: value })}
					options={DAYS}
					value={days}
				/>
				<SimpleSelect
					aria-label="Server"
					onChange={(server) => setFilters({ server })}
					options={withPicked(
						[{ label: "All servers", value: ALL }, ...servers],
						filters.server,
						"Not in these days"
					)}
					value={filters.server}
				/>
				<SimpleSelect
					aria-label="Mode"
					onChange={(mode) => setFilters({ mode })}
					options={withPicked(
						[
							{ label: "All modes", value: ALL },
							...named(data?.options.modes ?? []),
						],
						filters.mode,
						filters.mode
					)}
					value={filters.mode}
				/>
				<SimpleSelect
					aria-label="Map"
					onChange={(map) => setFilters({ map })}
					options={withPicked(
						[
							{ label: "All maps", value: ALL },
							...named(data?.options.maps ?? []),
						],
						filters.map,
						filters.map
					)}
					value={filters.map}
				/>
				<SimpleSelect
					aria-label="Launcher"
					onChange={(launcher) => setFilters({ launcher })}
					options={LAUNCHER}
					value={params.launcher ?? ALL}
				/>
			</FilterBar>
			<QueryState
				empty={null}
				error={data ? undefined : query.error}
				errorTitle="Couldn't load the numbers"
				isEmpty={!data}
				loading={query.isPending}
				onRetry={query.refetch}
				skeleton={<TableSkeleton />}
			>
				{data ? (
					<>
						<p className="text-muted-foreground text-sm">
							{formatUtcDate(data.from)} to {formatUtcDate(data.to)}, UTC.
						</p>
						<Numbers
							data={data}
							onSegment={(players) => setFilters({ players })}
							segment={segment}
						/>
					</>
				) : null}
			</QueryState>
		</div>
	);
}
