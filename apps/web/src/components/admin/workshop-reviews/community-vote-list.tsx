"use client";

import type {
	CommunityVoteQueueItem,
	CommunityVoteQueueResponse,
} from "@hype/contracts/community-votes";
import {
	keepPreviousData,
	useInfiniteQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { VoteIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { STAFF_QUEUES_KEY } from "@/components/admin/admin-sidebar";
import { FilterBar, FilterChips } from "@/components/admin/kit/controls";
import { Person } from "@/components/admin/kit/person";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState, Panel } from "@/components/admin/kit/surface";
import {
	IN_PLACE,
	useUrlFilters,
} from "@/components/admin/kit/use-url-filters";
import { Num } from "@/components/core/num";
import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { QueryState, SkeletonList } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { ReviewActions } from "@/components/workshop/review-actions";
import { api } from "@/lib/api-client";

import { WORKSHOP_REVIEWS_KEY } from "./review-bits";

const LIST_KEY = [...WORKSHOP_REVIEWS_KEY, "community-votes"] as const;

const CATEGORIES = [
	{ label: "All", value: "all" },
	{ label: "Bugs", value: "bug" },
	{ label: "Suggestions", value: "suggestion" },
	{ label: "Other", value: "none" },
] as const;

/** Address-bar filters; defaults stay out of it. */
const DEFAULTS = { category: "all" };

const EMPTY = {
	filtered: {
		hint: "Pick another category to see the rest.",
		title: "No vote matches",
	},
	none: {
		hint: "New votes from players show up here until a moderator accepts or closes them.",
		title: "No votes to review",
	},
};

/** Community votes nobody has reviewed yet, oldest first (#393). */
export function CommunityVoteList() {
	const [filters, setFilters] = useUrlFilters(DEFAULTS, IN_PLACE);
	const category =
		CATEGORIES.find((c) => c.value === filters.category)?.value ?? "all";
	const client = useQueryClient();
	const query = useInfiniteQuery({
		getNextPageParam: (last: CommunityVoteQueueResponse) => nextPageParam(last),
		// nextPageParam reads cursor and numbered pages; this list sends cursors.
		initialPageParam: undefined as string | number | undefined,
		// The rows stay while the category changes, until the new ones arrive.
		placeholderData: keepPreviousData,
		queryFn: ({ pageParam }) =>
			api.get<CommunityVoteQueueResponse>("/api/admin/community-votes", {
				category: category === "all" ? undefined : category,
				cursor: pageParam,
			}),
		queryKey: [...LIST_KEY, category],
	});
	const items = uniqueItems(query.data?.pages, (vote) => vote.id);
	const empty = EMPTY[category === "all" ? "none" : "filtered"];
	const refresh = () => {
		client.invalidateQueries({ queryKey: LIST_KEY });
		client.invalidateQueries({ queryKey: STAFF_QUEUES_KEY });
	};
	return (
		<div className="space-y-3">
			<FilterBar>
				<FilterChips
					className="[&_button]:h-11"
					label="Category"
					onChange={(next) => setFilters({ category: next })}
					options={CATEGORIES}
					value={category}
				/>
			</FilterBar>
			<p className="text-muted-foreground text-sm">
				Oldest first. Accepting or closing a vote ends voting on it, and the
				player who made it is told.
			</p>
			<QueryState
				empty={
					<EmptyState hint={empty.hint} icon={VoteIcon} title={empty.title} />
				}
				error={query.error}
				isEmpty={items.length === 0}
				loading={query.isPending}
				onRetry={query.refetch}
				skeleton={<SkeletonList className="h-28" count={3} />}
			>
				<ul className="grid gap-3">
					{items.map((vote) => (
						<li key={vote.id}>
							<VoteRow onChanged={refresh} vote={vote} />
						</li>
					))}
				</ul>
				<InfiniteEnd
					count={items.length}
					noun="votes"
					query={query}
					skeletonClassName="h-28 rounded-xl"
				/>
			</QueryState>
		</div>
	);
}

function VoteRow({
	onChanged,
	vote,
}: {
	onChanged: () => void;
	vote: CommunityVoteQueueItem;
}) {
	const { author } = vote;
	return (
		<Panel className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
			<div className="grid min-w-0 gap-3">
				<span className="flex flex-wrap items-center gap-2">
					{vote.expired ? (
						<StatusPill>Ended</StatusPill>
					) : (
						<StatusPill dot tone="good">
							Running
						</StatusPill>
					)}
					{vote.category === "bug" ? (
						<StatusPill tone="bad">Bug</StatusPill>
					) : null}
					{vote.category === "suggestion" ? (
						<StatusPill tone="accent">Suggestion</StatusPill>
					) : null}
				</span>
				<Link
					className="w-fit max-w-full break-words rounded-md py-2.5 font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
					href={`/forum/votes/${vote.id}` as Route}
				>
					{vote.title}
				</Link>
				<Person
					avatar={author.avatar}
					id={author.id}
					name={author.name}
					size="sm"
					steamId={author.steamId}
				/>
				<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground text-xs">
					<RelativeTime date={vote.createdAt} prefix="Asked" withTitle />
					{vote.endsAt ? (
						<RelativeTime
							date={vote.endsAt}
							prefix={vote.expired ? "Ended" : "Ends"}
							withTitle
						/>
					) : (
						<span>No end date</span>
					)}
					<span>
						<Num value={vote.votes} /> {vote.votes === 1 ? "answer" : "answers"}
					</span>
				</div>
			</div>
			<div className="[&_a]:min-h-11 [&_button]:min-h-11">
				<ReviewActions
					apiPath={`/api/workshop/votes/${vote.id}`}
					closeDescription="Closing ends voting. The reason is shown on the vote."
					editHref={`/forum/votes/${vote.id}/edit`}
					noun="vote"
					onChanged={onChanged}
					permissions={{ canAccept: true, canClose: true, canEdit: true }}
				/>
			</div>
		</Panel>
	);
}
