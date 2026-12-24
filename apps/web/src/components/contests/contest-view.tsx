"use client";

import { hasRole } from "@hype/auth/role-rank";
import {
	CONTEST_PRIZE,
	CONTEST_TYPE_LABEL,
	type ContestPhase,
} from "@hype/contracts/art-contests";
import type {
	ContestDetail,
	ContestEntriesPage,
} from "@hype/contracts/art-contests-schemas";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { SettingsIcon } from "lucide-react";
import Link from "next/link";

import { ViewerDate } from "@/components/core/viewer-date";
import { PageHeader } from "@/components/site/page-header";
import { RelativeTime } from "@/components/site/relative-time";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

import { contestKey, contestPath } from "./contest-queries";
import { EntryGallery } from "./entry-gallery";
import { MyEntryPanel } from "./my-entry-panel";
import { nextPhaseCheck, PHASE_LABEL, phaseDate } from "./phase";
import { WinnerBlock } from "./winner-block";

/** The three dates; the one the contest is in is filled stronger. */
function ContestDates({ contest }: { contest: ContestDetail }) {
	const dates: { at: string; label: string; phase: ContestPhase }[] = [
		{
			at: contest.submissionsStartAt,
			label: "Send in pictures from",
			phase: "submissions",
		},
		{ at: contest.votingStartsAt, label: "Voting starts", phase: "voting" },
		{ at: contest.votingEndsAt, label: "Voting ends", phase: "finished" },
	];
	return (
		<dl className="grid gap-2 md:grid-cols-3">
			{dates.map(({ at, label, phase }) => (
				<div
					className={cn(
						"rounded-xl p-4",
						phase === contest.phase ? "bg-tint-strong" : "bg-card"
					)}
					key={phase}
				>
					<dt className="text-muted-foreground text-sm">{label}</dt>
					<dd className="font-medium">
						<ViewerDate at={at} format="time" />
					</dd>
				</div>
			))}
		</dl>
	);
}

/**
 * One art contest: its dates, the winner, the viewer's own entry and the
 * gallery with the votes. It asks the server again at its next date, so an
 * open page moves to voting and to the result by itself.
 */
export function ContestView({
	initial,
	initialEntries,
}: {
	initial: ContestDetail;
	initialEntries?: ContestEntriesPage;
}) {
	const { data: me } = useMe();
	const { data: contest } = useQuery({
		initialData: initial,
		queryFn: () => api.get<ContestDetail>(contestPath(initial.id)),
		queryKey: contestKey(initial.id),
		refetchInterval: livePoll<ContestDetail>((data) =>
			nextPhaseCheck(data ?? initial)
		),
		staleTime: 60_000,
	});
	const signedIn = Boolean(me);
	const { at, prefix } = phaseDate(contest);
	return (
		<>
			<PageHeader
				actions={
					hasRole(me?.user.role, "mod") ? (
						<Button
							className="pointer-coarse:h-11 max-sm:h-11"
							nativeButton={false}
							render={<Link href="/admin/contests" />}
							variant="secondary"
						>
							<SettingsIcon aria-hidden /> Manage
						</Button>
					) : null
				}
				badge={
					<Badge
						variant={contest.phase === "finished" ? "secondary" : "default"}
					>
						{PHASE_LABEL[contest.phase]}
					</Badge>
				}
				title={contest.title}
			/>
			<div className="space-y-6">
				<div className="max-w-prose space-y-2 text-[15px]">
					<p className="whitespace-pre-line break-words">
						{contest.description}
					</p>
					<p className="text-muted-foreground">
						{CONTEST_TYPE_LABEL[contest.type]}. {CONTEST_PRIZE[contest.type]}
					</p>
					<p className="text-muted-foreground">
						<RelativeTime date={at} prefix={prefix} />
					</p>
				</div>
				<ContestDates contest={contest} />
				{contest.winner ? (
					<WinnerBlock type={contest.type} winner={contest.winner} />
				) : null}
				<MyEntryPanel contest={contest} signedIn={signedIn} />
				<EntryGallery
					contest={contest}
					initial={initialEntries}
					signedIn={signedIn}
				/>
			</div>
		</>
	);
}
