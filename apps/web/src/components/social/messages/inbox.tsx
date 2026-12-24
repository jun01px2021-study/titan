"use client";

// The inbox at /messages (#249): one row per player, the latest message
// first. A row opens the conversation at its own address.
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

import { PlayerName } from "@/components/flair/player-name";
import { MoreSkeleton } from "@/components/site/load-more";
import { QueryView } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { AuthorAvatar, RoleBadge } from "@/components/social/author";

import { type InboxPage, type InboxRow, useInbox } from "./message-queries";
import { SAMPLE_INBOX } from "./message-samples";

function Row({ row }: { row: InboxRow }) {
	const { last, player, unread } = row;
	const isNew = unread > 0;
	return (
		<li>
			<Link
				className="flex items-center gap-3 rounded-2xl px-3 py-3 outline-none transition-colors hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring"
				href={`/messages/${player.steamId}` as Route}
			>
				<AuthorAvatar author={player} />
				<span className="min-w-0 flex-1">
					<span className="flex items-center gap-1.5">
						<span className="truncate font-medium text-sm">
							<PlayerName
								birthday={player.birthday}
								flair={player.flair}
								nameColor={player.nameColor}
								steamId={player.steamId}
								tags={player.tags}
								title={player.title}
							>
								{player.name}
							</PlayerName>
						</span>
						<RoleBadge badge={player.badge} />
						<RelativeTime
							className="ml-auto shrink-0 text-muted-foreground text-xs"
							date={last.at}
						/>
					</span>
					<span className="mt-0.5 flex items-center gap-2">
						<span
							className={cn(
								"min-w-0 flex-1 truncate text-sm",
								isNew ? "font-medium" : "text-muted-foreground"
							)}
						>
							{last.mine ? "You: " : null}
							{last.text}
						</span>
						{isNew ? (
							<Badge className="shrink-0 tabular-nums">
								{unread > 99 ? "99+" : String(unread)}
								<span className="sr-only"> unread</span>
							</Badge>
						) : null}
					</span>
				</span>
			</Link>
		</li>
	);
}

export function InboxList({ rows }: { rows: readonly InboxRow[] }) {
	return (
		<ul className="-mx-3 divide-y">
			{rows.map((row) => (
				<Row key={row.player.steamId} row={row} />
			))}
		</ul>
	);
}

export function Inbox({ initial }: { initial?: InboxPage }) {
	const list = useInbox(initial);
	const rows = list.data?.pages.flatMap((page) => page.items) ?? [];
	return (
		<QueryView
			data={list.data ? rows : undefined}
			empty={
				<Empty className="py-12">
					<EmptyHeader>
						<EmptyTitle>No messages yet</EmptyTitle>
						<EmptyDescription>
							Open a player's profile and press Message to write to them. What
							they send you shows up here.
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<Button
							nativeButton={false}
							render={<Link href="/profiles" />}
							size="sm"
							variant="outline"
						>
							Find a player
						</Button>
					</EmptyContent>
				</Empty>
			}
			error={list.data ? null : list.error}
			errorTitle="Couldn't load your messages"
			// A page can come back without rows (deleted accounts) and still have
			// a next one: then "Load more" shows, not the empty state.
			isEmpty={(loaded) => loaded.length === 0 && !list.hasNextPage}
			label="Loading your messages"
			loading={list.isPending}
			onRetry={() => list.refetch()}
			sample={SAMPLE_INBOX}
		>
			{(shown) => (
				<div>
					<InboxList rows={shown} />
					{list.isFetchingNextPage ? (
						<div className="pt-3">
							<MoreSkeleton className="h-14 rounded-2xl" />
						</div>
					) : null}
					{list.hasNextPage && !list.isFetchingNextPage ? (
						<div className="flex justify-center py-3">
							<Button
								onClick={() => list.fetchNextPage()}
								size="sm"
								variant="outline"
							>
								Load more
							</Button>
						</div>
					) : null}
				</div>
			)}
		</QueryView>
	);
}
