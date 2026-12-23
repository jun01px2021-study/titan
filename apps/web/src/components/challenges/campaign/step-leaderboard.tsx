"use client";

import type { ChallengeLeaderboard } from "@hype/contracts/challenges";
import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useInfiniteQuery } from "@tanstack/react-query";

import { Num } from "@/components/core/num";
import { QueryError } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { challengeBoardKey } from "@/lib/live/query-keys";
import { LIVE_PAUSED_META } from "@/lib/live/topics";

import { UserChip } from "../user-chip";
import { formatDateTime, formatDuration } from "../utils";

/** "0d 0h 12m 4s" without the empty parts in front. */
const EMPTY_PARTS = /^(0[dhm] )+/;

/**
 * The players who completed one step, first one first, inside the step sheet
 * (#1740). The server leaves everyone else out, so the places, the count and
 * the pages agree.
 */
export function StepLeaderboard({ id }: { id: string }) {
	const board = useInfiniteQuery({
		getNextPageParam: (last: ChallengeLeaderboard, pages) => {
			const loaded = pages.reduce((sum, page) => sum + page.rows.length, 0);
			return last.rows.length > 0 && loaded < last.participants
				? pages.length + 1
				: undefined;
		},
		initialPageParam: 1,
		// The list stays as it was opened: rows never move while it is read.
		meta: LIVE_PAUSED_META,
		queryFn: ({ pageParam }) =>
			api.get<ChallengeLeaderboard>(
				`/api/challenges/leaderboards/challenge/${id}`,
				{ page: pageParam }
			),
		queryKey: challengeBoardKey("challenge", id),
	});
	if (board.isPending) {
		return (
			<div className="space-y-2">
				<Skeleton className="h-10" />
				<Skeleton className="h-10" />
				<Skeleton className="h-10" />
			</div>
		);
	}
	if (!board.data) {
		return (
			<QueryError
				error={board.error}
				onRetry={() => board.refetch()}
				title="Couldn't load the leaderboard"
			/>
		);
	}
	const rows = board.data.pages.flatMap((page) => page.rows);
	const total = board.data.pages.at(-1)?.participants ?? 0;
	if (rows.length === 0) {
		return (
			<p className="py-2 text-muted-foreground">
				Nobody has completed this step yet.
			</p>
		);
	}
	return (
		<div className="space-y-2">
			<p className="text-muted-foreground text-xs">
				<Num value={total} /> {total === 1 ? "player" : "players"} completed
				this step
			</p>
			<ol>
				{rows.map((row) => (
					<li className="flex items-center gap-3 py-1.5" key={row.rank}>
						<span className="w-6 shrink-0 text-right text-muted-foreground tabular-nums">
							<Num value={row.rank} />
						</span>
						<span className="flex min-w-0 flex-1">
							<UserChip user={row.user} />
						</span>
						<span className="shrink-0 text-right text-muted-foreground text-xs tabular-nums">
							{row.completedAt
								? formatDateTime(row.completedAt)
								: "Date not recorded"}
							{row.timeTakenSeconds === null ? null : (
								<span className="block">
									in{" "}
									{formatDuration(row.timeTakenSeconds).replace(
										EMPTY_PARTS,
										""
									)}
								</span>
							)}
						</span>
					</li>
				))}
			</ol>
			{board.hasNextPage ? (
				<Button
					busy={board.isFetchingNextPage}
					onClick={() => board.fetchNextPage()}
					size="sm"
					variant="outline"
				>
					Show more
				</Button>
			) : null}
		</div>
	);
}
