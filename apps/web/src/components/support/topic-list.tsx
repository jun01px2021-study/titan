"use client";

import { searchWords } from "@hype/contracts/search-words";
import type { TopicList, TopicListItem } from "@hype/contracts/support-topics";
import { Badge } from "@hype/ui/components/badge";
import Link from "next/link";

import { Highlight } from "@/components/site/highlight";
import { InfiniteEnd } from "@/components/site/infinite-list";
import { RelativeTime } from "@/components/site/relative-time";
import { useEndless } from "@/components/site/use-endless";
import { PlayerLink } from "@/components/social/profile-hover";
import { countLabel } from "@/lib/format";
import { listHref } from "@/lib/search-query";

import { topicPath } from "./format";
import { PersonAvatar } from "./person-chip";
import { TopicLockedBadge } from "./topic-badges";

function TopicRow({
	topic,
	words,
}: {
	topic: TopicListItem;
	words: readonly string[];
}) {
	const { author } = topic;
	return (
		<li className="flex items-start gap-3 px-4 py-3">
			<PersonAvatar person={author} />
			<div className="min-w-0 flex-1 space-y-1">
				<Link
					className="line-clamp-2 break-words font-medium text-sm hover:underline"
					href={topicPath(topic.number)}
				>
					<Highlight text={topic.title} words={words} />
				</Link>
				<p className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground text-xs">
					{author.steamId ? (
						<PlayerLink className="hover:underline" steamId={author.steamId}>
							{author.name}
						</PlayerLink>
					) : (
						<span>{author.name}</span>
					)}
					<span aria-hidden="true">·</span>
					<RelativeTime date={topic.createdAt} withTitle />
					<span aria-hidden="true">·</span>
					<span>
						<Highlight text={topic.category} words={words} />
					</span>
					<span aria-hidden="true">·</span>
					<span>{countLabel(topic.commentCount, "comment")}</span>
				</p>
			</div>
			<div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row">
				{topic.answered ? (
					<Badge variant="secondary">Staff replied</Badge>
				) : null}
				{topic.locked ? <TopicLockedBadge /> : null}
			</div>
		</li>
	);
}

/**
 * Public support topics on /support/topics (#166): the server renders the
 * first page, the next pages load as the list end nears the screen.
 */
export function PublicTopicList({
	first,
	limit,
	view,
}: {
	first: TopicList;
	limit: number;
	/** The search and the category of the address. */
	view: { category?: string; q?: string };
}) {
	const { items, lastPage, list } = useEndless<TopicListItem>({
		first,
		key: (topic) => topic.number,
		path: "/api/support/topics",
		query: { ...view, limit },
		queryKey: ["support", "topics"],
	});
	// A real link to the next page, so "Load more" works before the script.
	const next =
		lastPage && lastPage.page < lastPage.pages
			? listHref("/support/topics", { ...view, page: lastPage.page + 1 })
			: undefined;
	const words = searchWords(view.q ?? "");
	return (
		<div>
			<ul className="divide-y overflow-hidden rounded-2xl bg-card">
				{items.map((topic) => (
					<TopicRow key={topic.number} topic={topic} words={words} />
				))}
			</ul>
			<InfiniteEnd
				count={items.length}
				nextHref={next}
				noun="topics"
				query={list}
				skeletonClassName="h-14 rounded-lg"
			/>
		</div>
	);
}
