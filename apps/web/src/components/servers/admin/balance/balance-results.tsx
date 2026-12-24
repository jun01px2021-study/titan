"use client";

import type { BalanceListId } from "@hype/contracts/balance/lists";
import type {
	BalanceMissionResult,
	BalanceVersionResult,
} from "@hype/contracts/balance/results";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { useQuery } from "@tanstack/react-query";
import { TimerIcon } from "lucide-react";
import Link from "next/link";

import { EmptyState, Panel, PanelTitle } from "@/components/admin/kit/surface";
import {
	missionTime,
	missionTimesHref,
} from "@/components/stats/mission-times";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { balanceResultsQuery } from "./balance-queries";

const NUMBER = "text-right tabular-nums";

/** "3 of 20 (15%)" */
function lostText({ lostTries, tries }: BalanceVersionResult): string {
	return tries === 0
		? "-"
		: `${lostTries} of ${tries} (${Math.round((lostTries / tries) * 100)}%)`;
}

function Mission({
	list,
	mission: { extended, id, map, name, versions },
}: {
	list: BalanceListId;
	mission: BalanceMissionResult;
}) {
	const x1000 = list === "x1000" || list === "x1000-mvm";
	return (
		<li>
			<Panel className="space-y-3">
				<PanelTitle
					hint={extended ? `${map}, extended upgrades` : map}
					title={
						<Link
							className="hover:underline"
							href={missionTimesHref(id, { extended, x1000 })}
						>
							{name}
						</Link>
					}
				/>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Version</TableHead>
							<TableHead className={NUMBER}>Runs</TableHead>
							<TableHead className={NUMBER}>Middle time</TableHead>
							<TableHead className={NUMBER}>Lost tries</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{versions.map((result) => (
							<TableRow key={result.version}>
								<TableCell>
									{result.version === 0
										? "Config file"
										: `Version ${result.version}`}
								</TableCell>
								<TableCell className={NUMBER}>{result.runs}</TableCell>
								<TableCell className={NUMBER}>
									{result.seconds === null ? "-" : missionTime(result.seconds)}
								</TableCell>
								<TableCell className={NUMBER}>{lostText(result)}</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</Panel>
		</li>
	);
}

/** The versions of a list side by side, on every mission played with it. */
export function BalanceResultsView({ list }: { list: BalanceListId }) {
	const { data, error, refetch } = useQuery(balanceResultsQuery(list));
	if (!data) {
		return error ? (
			<LoadError
				error={error}
				onRetry={() => refetch()}
				title="Could not load the runs"
			/>
		) : (
			<SkeletonRows className="h-40 rounded-xl" count={3} />
		);
	}
	if (data.items.length === 0) {
		return (
			<EmptyState
				hint="Finished waves and runs show up here with the version they were played on. Older runs did not save one."
				icon={TimerIcon}
				title="No Mann vs. Machine runs with this list yet"
			/>
		);
	}
	return (
		<>
			<p className="text-muted-foreground text-sm">
				Mann vs. Machine runs that count for the records. Half of the runs were
				faster than the middle time. Lost tries also count teams that never
				finished.
			</p>
			<ul className="space-y-3">
				{data.items.map((mission) => (
					<Mission
						key={`${mission.id}:${mission.extended}`}
						list={list}
						mission={mission}
					/>
				))}
			</ul>
		</>
	);
}
