"use client";

// The players you wrote with (#249), in the sidebar that Chat and Messages
// share: one row per player, the latest message first. A row opens the
// conversation at its own address.
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { SettingsIcon, UserSearchIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode, Ref } from "react";

import { EmoteText } from "@/components/chat/emote-text";
import { PlayerName } from "@/components/flair/player-name";
import { MoreSkeleton } from "@/components/site/load-more";
import { QueryView } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { AuthorAvatar, RoleBadge } from "@/components/social/author";

import { emotesOf, type InboxRow, useInbox } from "./message-queries";
import { SAMPLE_INBOX } from "./message-samples";

/** One player, laid out like a channel's row (ChannelRow). */
function Row({
	active,
	emotes,
	row,
}: {
	active: boolean;
	emotes: Record<string, string>;
	row: InboxRow;
}) {
	const { last, player, unread } = row;
	const isNew = unread > 0;
	return (
		<li>
			<Link
				aria-current={active ? "page" : undefined}
				className={cn(
					"flex items-center gap-3 rounded-2xl px-3 py-2.5 outline-none transition-colors hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring",
					active && "bg-tint"
				)}
				data-chat-player
				href={`/messages/${player.steamId}` as Route}
			>
				<AuthorAvatar author={player} className="size-11" size="lg" />
				<span className="min-w-0 flex-1">
					<span className="flex items-center gap-1.5">
						<span className="truncate font-bold text-[15px]">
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
							past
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
							<EmoteText
								emotes={emotes}
								imageClassName="size-4"
								text={last.text}
							/>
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

function HeadLink({
	children,
	href,
	label,
}: {
	children: ReactNode;
	href: "/profiles" | "/settings/privacy";
	label: string;
}) {
	return (
		<Button
			aria-label={label}
			className="rounded-full"
			nativeButton={false}
			render={<Link href={href} />}
			size="icon"
			title={label}
			variant="ghost"
		>
			{children}
		</Button>
	);
}

export function Inbox({
	activePlayer,
	q,
	ref,
}: {
	/** SteamID64 of the open conversation. */
	activePlayer: string | null;
	/** Shows only the players with this in their name. */
	q: string;
	ref: Ref<HTMLElement>;
}) {
	const list = useInbox();
	const rows = list.data?.pages.flatMap((page) => page.items) ?? [];
	const emotes = emotesOf(list.data?.pages);
	const word = q.toLowerCase();
	const shown = rows.filter(({ player }) =>
		player.name.toLowerCase().includes(word)
	);
	return (
		<section aria-labelledby="chat-players" className="pt-3" ref={ref}>
			<div className="flex items-center gap-1 px-3 pb-1">
				<h3
					className="mr-auto font-display font-extrabold text-lg uppercase leading-none"
					id="chat-players"
				>
					Messages
				</h3>
				<HeadLink href="/profiles" label="Find a player">
					<UserSearchIcon />
				</HeadLink>
				<HeadLink href="/settings/privacy" label="Who can write to me">
					<SettingsIcon />
				</HeadLink>
			</div>
			<QueryView
				data={list.data ? shown : undefined}
				empty={
					<p className="px-3 py-6 text-center text-muted-foreground text-sm">
						{q
							? "No player you wrote with matches that search."
							: "No messages yet. Press Message on a player's profile to write to them."}
					</p>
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
				{(loaded) => (
					<div>
						<ul aria-label="Players" className="space-y-0.5">
							{loaded.map((row) => (
								<Row
									active={row.player.steamId === activePlayer}
									emotes={emotes}
									key={row.player.steamId}
									row={row}
								/>
							))}
						</ul>
						{list.isFetchingNextPage ? (
							<div className="pt-2">
								<MoreSkeleton className="h-16 rounded-2xl" />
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
		</section>
	);
}
