"use client";

import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { Skeleton } from "@hype/ui/components/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { Credits, Num } from "@/components/core/num";
import { pressRowLink } from "@/components/core/row-link";
import { ItemStrip } from "@/components/items/item-tile";
import { NewHere, useNewIds } from "@/components/site/section-visit";
import { CommentCount } from "@/components/social/comment-count";
import { useMe } from "@/hooks/use-me";
import { newFirst } from "@/hooks/use-news";
import { api } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { GIVEAWAYS_ACTIVE_KEY, GIVEAWAYS_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import { Countdown } from "./countdown";
import { useCursorList } from "./cursor-list";
import { JoinGiveawayButton } from "./join-giveaway-button";
import { NewGiveawayDialog } from "./new-giveaway-dialog";
import { QueryState, SkeletonList } from "./query-state";
import { priceLine } from "./stake-price";
import type { GiveawayRow } from "./types";
import { UserChip } from "./user-chip";

function Outcome({ ended, row }: { ended?: boolean; row: GiveawayRow }) {
	if (!ended) {
		return <Countdown to={row.endsAt} />;
	}
	if (row.returnedToHost) {
		return (
			<span className="text-muted-foreground text-xs">Returned to host</span>
		);
	}
	return <UserChip user={row.winner} />;
}

function GiveawayTitle({
	className,
	row,
}: {
	className?: string;
	row: GiveawayRow;
}) {
	return (
		<div className={cn("flex items-center gap-2", className)}>
			<span className="min-w-0 max-md:line-clamp-2 md:truncate">
				<Link
					className="hover:underline"
					data-row-link=""
					href={`/arcade/giveaways/${row.id}` as Route}
				>
					<span className="text-muted-foreground">#{row.number}</span>{" "}
					{row.title}
				</Link>
				<NewHere className="ml-1.5" id={row.id} />
			</span>
			<CommentCount value={row.commentCount} />
		</div>
	);
}

/** What a number in a phone's row is; from `md` up the column head says it. */
function PhoneLabel({ children }: { children: string }) {
	return (
		<span className="font-sans text-muted-foreground md:hidden">
			{children}{" "}
		</span>
	);
}

/**
 * A table from `md` up. On a phone each giveaway is a block: title, host and
 * Join, then all its items, then the numbers, so nothing is off the side.
 */
function GiveawayTable({
	rows,
	ended,
}: {
	rows: GiveawayRow[];
	ended?: boolean;
}) {
	const newIds = useNewIds();
	return (
		<Table className="max-md:block">
			<TableHeader className="max-md:hidden">
				<TableRow>
					<TableHead className="pl-6">Host</TableHead>
					<TableHead>Title</TableHead>
					<TableHead>Items</TableHead>
					<TableHead className="text-right">Value</TableHead>
					<TableHead className="text-right">Entries</TableHead>
					<TableHead className="pr-6 text-right">
						{ended ? "Winner" : "Ends in"}
					</TableHead>
					{ended ? null : (
						<TableHead className="pr-6">
							<span className="sr-only">Join</span>
						</TableHead>
					)}
				</TableRow>
			</TableHeader>
			<TableBody className="max-md:block">
				{newFirst(rows, (g) => newIds.has(g.id)).map((g) => (
					<TableRow
						className="cursor-pointer max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-2.5 max-md:px-4 max-md:py-3.5"
						key={g.id}
						onClick={pressRowLink}
					>
						<TableCell className="pl-6 max-md:min-w-0 max-md:flex-1 max-md:p-0">
							<GiveawayTitle
								className="mb-2 whitespace-normal md:hidden"
								row={g}
							/>
							<UserChip user={g.host} />
						</TableCell>
						<TableCell className="max-w-64 max-md:hidden">
							<GiveawayTitle row={g} />
						</TableCell>
						<TableCell className="max-md:order-2 max-md:basis-full max-md:p-0">
							<ItemStrip extraOf={priceLine} items={g.items} max={6} />
						</TableCell>
						<TableCell className="text-right font-mono tabular-nums max-md:order-3 max-md:p-0">
							<span className="inline-flex items-center gap-1">
								<Credits cents={g.pot} />
							</span>
						</TableCell>
						<TableCell className="text-right font-mono tabular-nums max-md:order-3 max-md:p-0">
							<PhoneLabel>Entries</PhoneLabel>
							<Num value={g.entryCount} />
							{g.maxEntries > 0 ? ` / ${formatNumber(g.maxEntries)}` : ""}
						</TableCell>
						<TableCell
							className={cn(
								"pr-6 text-right max-md:order-3 max-md:flex max-md:min-w-0 max-md:items-center max-md:gap-2.5 max-md:p-0",
								ended ? "max-md:basis-full" : "max-md:gap-1"
							)}
						>
							<PhoneLabel>{ended ? "Winner" : "Ends in"}</PhoneLabel>
							<Outcome ended={ended} row={g} />
						</TableCell>
						{ended ? null : (
							<TableCell
								className="pr-6 text-right max-md:order-1 max-md:p-0"
								onClick={(event) => event.stopPropagation()}
							>
								<JoinGiveawayButton giveaway={g} size="sm" />
							</TableCell>
						)}
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

export function GiveawaysLobby({ initial }: { initial: GiveawayRow[] | null }) {
	const me = useMe();
	const [open, setOpen] = useState(false);
	const active = useQuery({
		initialData: initial ? { items: initial } : undefined,
		queryFn: () => api.get<{ items: GiveawayRow[] }>("/api/casino/giveaways"),
		queryKey: GIVEAWAYS_ACTIVE_KEY,
		refetchInterval: livePoll(3000),
		retry: false,
	});
	const { items: endedRows, query: ended } = useCursorList<GiveawayRow>({
		path: "/api/casino/giveaways/ended",
		queryKey: [...GIVEAWAYS_KEY, "ended"],
	});
	const activeRows = active.data?.items ?? [];
	return (
		<div className="space-y-4">
			<Card>
				<CardHeader>
					<CardTitle>Active giveaways</CardTitle>
					<CardDescription>Ending soonest first.</CardDescription>
					<CardAction>
						<Button disabled={!me.data} onClick={() => setOpen(true)} size="sm">
							<PlusIcon />
							New giveaway
						</Button>
					</CardAction>
				</CardHeader>
				<CardContent className="px-0">
					<QueryState
						empty={
							<p className="px-6 py-8 text-center text-muted-foreground text-sm">
								No active giveaways. Be the first to share some items!
							</p>
						}
						error={activeRows.length === 0 ? active.error : null}
						errorTitle="Couldn't load the active giveaways"
						isEmpty={activeRows.length === 0}
						loading={active.isPending}
						onRetry={() => active.refetch()}
						skeleton={
							<div className="space-y-2 px-6">
								<SkeletonList className="h-10" count={2} />
							</div>
						}
					>
						<GiveawayTable rows={activeRows} />
					</QueryState>
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>Ended</CardTitle>
				</CardHeader>
				<CardContent className="space-y-3 px-0">
					<QueryState
						empty={
							<p className="px-6 py-6 text-center text-muted-foreground text-sm">
								No ended giveaways yet.
							</p>
						}
						error={endedRows.length === 0 ? ended.error : null}
						errorTitle="Couldn't load the ended giveaways"
						isEmpty={endedRows.length === 0}
						loading={ended.isPending}
						onRetry={() => ended.refetch()}
						skeleton={
							<div className="px-6">
								<Skeleton className="h-24" />
							</div>
						}
					>
						<GiveawayTable ended rows={endedRows} />
					</QueryState>
					{ended.hasNextPage || ended.isFetchNextPageError ? (
						<div className="px-6">
							<Button
								className="w-full"
								disabled={ended.isFetchingNextPage}
								onClick={() => ended.fetchNextPage()}
								variant="outline"
							>
								{ended.isFetchNextPageError
									? "Couldn't load more — retry"
									: "Load more"}
							</Button>
						</div>
					) : null}
				</CardContent>
			</Card>
			<NewGiveawayDialog onOpenChange={setOpen} open={open} />
		</div>
	);
}
