"use client";

import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Skeleton } from "@hype/ui/components/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { useQuery } from "@tanstack/react-query";
import { CheckIcon, ClockIcon, PauseIcon, PlayIcon } from "lucide-react";
import { useState } from "react";
import { Num } from "@/components/core/num";
import { QueryError } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { challengeBoardKey } from "@/lib/live/query-keys";
import { LIVE_PAUSED_META } from "@/lib/live/topics";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";
import type { SetLeaderboard, SetLeaderboardRow } from "./types";
import { UserChip } from "./user-chip";
import { formatDateTime } from "./utils";

/** With live refresh on, poll this often while the live stream is down. */
const LIVE_REFRESH_MS = 2000;

function StatusIcon({ status }: { status: SetLeaderboardRow["status"] }) {
	if (status === "completed") {
		return (
			<CheckIcon aria-label="Completed" className="size-4 text-emerald-500" />
		);
	}
	return (
		<ClockIcon
			aria-label="In progress"
			className="size-4 text-muted-foreground"
		/>
	);
}

function SetRows({ rows }: { rows: SetLeaderboardRow[] }) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Player</TableHead>
					<TableHead>Progress</TableHead>
					<TableHead className="text-center">Status</TableHead>
					<TableHead>Started</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{rows.map((r, i) => (
					<TableRow key={r.user?.userId ?? i}>
						<TableCell>
							<UserChip user={r.user} />
						</TableCell>
						<TableCell className="font-mono text-xs tabular-nums">
							<span className="font-medium text-sm">
								{r.percent.toFixed(2)}%
							</span>
							<br />
							{r.completed}/{r.total}
						</TableCell>
						<TableCell>
							<div className="flex justify-center">
								<StatusIcon status={r.status} />
							</div>
						</TableCell>
						<TableCell className="text-xs">
							{formatDateTime(r.receivedAt)}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

function LeaderboardRows({ board }: { board: SetLeaderboard }) {
	return (
		<>
			{board.participants > board.rows.length ? (
				<p className="text-muted-foreground text-xs">
					Showing the top <Num value={board.rows.length} /> of{" "}
					<Num value={board.participants} /> players.
				</p>
			) : null}
			<SetRows rows={board.rows} />
		</>
	);
}

/** Player progress on a whole campaign, with optional 2s live refresh. */
export function LeaderboardDialog({
	setId,
	onClose,
}: {
	onClose: () => void;
	/** The campaign; null: closed. */
	setId: string | null;
}) {
	const [live, setLive] = useState(false);
	const query = useQuery({
		enabled: setId !== null,
		queryFn: () =>
			api.get<SetLeaderboard>(`/api/challenges/leaderboards/set/${setId}`),
		// Live refresh off: hints leave the board as loaded.
		meta: live ? undefined : LIVE_PAUSED_META,
		queryKey: challengeBoardKey("set", setId ?? undefined),
		refetchInterval: live ? livePoll(LIVE_REFRESH_MS) : false,
	});
	const toggleLive = () => {
		const next = !live;
		setLive(next);
		if (next) {
			// Hints were skipped while paused: catch up at once.
			query.refetch();
		}
		toast(
			next
				? "This leaderboard will refresh automatically."
				: "This leaderboard has stopped refreshing."
		);
	};
	const { data } = query;
	const empty = data !== undefined && data.rows.length === 0;
	return (
		<Dialog
			onOpenChange={(open) => {
				if (!open) {
					setLive(false);
					onClose();
				}
			}}
			open={setId !== null}
		>
			<DialogContent className="sm:max-w-4xl">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2">
						{query.isPending ? <Skeleton className="h-5 w-48" /> : null}
						{data && !empty ? data.name : null}
						{empty ? "Nobody has started on this yet." : null}
						{live ? <Badge variant="outline">Live</Badge> : null}
					</DialogTitle>
					<DialogDescription className="whitespace-pre-line">
						{data && !empty ? data.description || "No description." : null}
					</DialogDescription>
				</DialogHeader>
				{query.isPending ? (
					<div className="space-y-2">
						<Skeleton className="h-10" />
						<Skeleton className="h-10" />
						<Skeleton className="h-10" />
					</div>
				) : null}
				{query.isError ? (
					<QueryError
						error={query.error}
						onRetry={() => query.refetch()}
						title="Couldn't load the leaderboard"
					/>
				) : null}
				{data && !empty ? <LeaderboardRows board={data} /> : null}
				<div>
					<Button
						disabled={!data}
						onClick={toggleLive}
						size="sm"
						variant={live ? "destructive" : "outline"}
					>
						{live ? <PauseIcon /> : <PlayIcon />}
						{live ? "Stop live refresh" : "Start live refresh"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
