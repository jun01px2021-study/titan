"use client";

import { hasRole } from "@hype/auth/role-rank";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";

import { QualityChip } from "@/components/items/history/history-parts";
import { Highlight } from "@/components/site/highlight";
import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { RelativeTime } from "@/components/site/relative-time";
import { SkeletonOf } from "@/components/site/skullet";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { roleOf } from "@/lib/staff-role";

import { DailyContractActions } from "./daily-actions";
import { formatDateTime } from "./format";
import { HardBadge } from "./quest-list";
import { SectionEmpty } from "./section";
import type { QuestReportsResponse, ReportedQuest } from "./types";

/** Layout only: a page of player reports, never shown. */
const SAMPLE_REPORTS: QuestReportsResponse = {
	items: Array.from({ length: 8 }, (_, n) => ({
		createdAt: "2026-12-01T12:00:00.000Z",
		description: "The kill counter did not go up after the round ended.",
		id: `sample-report-${n}`,
		legacyId: 4100 + n,
		reporter: {
			avatar: "",
			name: "Scoutmaster",
			steamId: `7656119800000000${n}`,
		},
	})),
	limit: 25,
	page: 1,
	pages: 1,
	quest: {
		description: "Win 5 rounds on payload maps",
		enabled: true,
		hard: false,
		id: "sample",
		points: 10,
		reward: 100,
	},
	total: 8,
};

function ReportsTable({ questId }: { questId: string }) {
	const query = useInfiniteQuery({
		getNextPageParam: (last: QuestReportsResponse) => nextPageParam(last),
		initialPageParam: 1,
		queryFn: ({ pageParam }) =>
			api.get<QuestReportsResponse>(
				`/api/progression/quests/${questId}/reports`,
				{ limit: 25, page: pageParam }
			),
		queryKey: ["progression", "quest-reports", questId],
	});
	const first = query.data?.pages[0];
	// Every page loaded so far, as one.
	const data = first && {
		...first,
		items: uniqueItems(query.data?.pages, (r) => r.id),
	};
	if (!query.isPending) {
		if (!data) {
			return <SectionEmpty>Could not load reports.</SectionEmpty>;
		}
		if (data.items.length === 0) {
			return <SectionEmpty>No reports.</SectionEmpty>;
		}
	}
	return (
		<SkeletonOf
			data={data ?? null}
			label="Loading reports"
			sample={SAMPLE_REPORTS}
		>
			{(reports) => (
				<div className="max-h-[60vh] overflow-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead className="w-16">ID</TableHead>
								<TableHead className="w-40">Date</TableHead>
								<TableHead className="w-44">Steam ID</TableHead>
								<TableHead>Description</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{reports.items.map((r) => (
								<TableRow key={r.id}>
									<TableCell className="font-mono text-xs">
										{r.legacyId ?? r.id.slice(-6)}
									</TableCell>
									<TableCell className="text-xs">
										{formatDateTime(r.createdAt)}
										<div className="text-muted-foreground">
											<RelativeTime date={r.createdAt} />
										</div>
									</TableCell>
									<TableCell className="font-mono text-xs">
										{r.reporter.name ? (
											<div className="font-sans">{r.reporter.name}</div>
										) : null}
										{r.reporter.steamId}
									</TableCell>
									<TableCell className="whitespace-pre-wrap text-xs">
										{r.description}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
					{reports.pages > 1 ? (
						<InfiniteEnd
							className="sticky left-0"
							count={reports.items.length}
							inPanel
							noun="reports"
							query={query}
							skeletonClassName="h-10"
						/>
					) : null}
				</div>
			)}
		</SkeletonOf>
	);
}

/**
 * Reported quests; staff can open the list of player reports (legacy modal),
 * and an admin fixes the contract or turns it off right there (#1699).
 */
export function ReportedQuests({
	quests,
	words = [],
}: {
	quests: ReportedQuest[];
	/** Searched words to mark in the descriptions. */
	words?: readonly string[];
}) {
	const { data: me } = useMe();
	const isStaff = Boolean(me && hasRole(roleOf(me), "mod"));
	const [open, setOpen] = useState<ReportedQuest | null>(null);

	if (quests.length === 0) {
		return <SectionEmpty>No contracts were reported.</SectionEmpty>;
	}
	return (
		<>
			<ul className="divide-y">
				{quests.map((q) => {
					const body = (
						<>
							<span className="min-w-0 text-left text-sm leading-snug">
								<Highlight text={q.description} words={words} />
								{q.hard ? (
									<span className="ml-2 align-middle">
										<HardBadge />
									</span>
								) : null}
								{q.rarity ? (
									<QualityChip
										className="ml-2 align-middle"
										quality={q.rarity}
									/>
								) : null}
							</span>
							<span className="shrink-0 font-mono text-muted-foreground text-xs tabular-nums">
								{q.reports} {q.reports === 1 ? "report" : "reports"}
							</span>
						</>
					);
					return (
						<li className="flex items-center gap-2 pr-3" key={q.id}>
							{isStaff ? (
								<button
									className="flex min-w-0 flex-1 items-start justify-between gap-3 py-2.5 pl-3 hover:bg-muted/50"
									onClick={() => setOpen(q)}
									type="button"
								>
									{body}
								</button>
							) : (
								<div className="flex min-w-0 flex-1 items-start justify-between gap-3 py-2.5 pl-3">
									{body}
								</div>
							)}
							<DailyContractActions quest={q} />
						</li>
					);
				})}
			</ul>
			<Dialog onOpenChange={(v) => !v && setOpen(null)} open={open !== null}>
				<DialogContent className="sm:max-w-3xl">
					<DialogHeader>
						<DialogTitle>Contract reports</DialogTitle>
						<DialogDescription>{open?.description}</DialogDescription>
					</DialogHeader>
					{open ? (
						<>
							<DailyContractActions
								layout="buttons"
								onDone={() => setOpen(null)}
								quest={open}
							/>
							<ReportsTable questId={open.id} />
						</>
					) : null}
				</DialogContent>
			</Dialog>
		</>
	);
}
