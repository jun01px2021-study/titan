"use client";

import {
	STAFF_VOTE_STATUSES,
	type StaffVoteSort,
} from "@hype/contracts/staff-votes";
import {
	WORKSHOP_REVIEW_KIND_TEXT,
	WORKSHOP_REVIEW_KINDS,
	WORKSHOP_REVIEW_SORTS,
	type WorkshopReviewListResponse,
	type WorkshopReviewSummary,
} from "@hype/contracts/workshop-reviews";
import { useQuery } from "@tanstack/react-query";
import { VoteIcon } from "lucide-react";
import Link from "next/link";

import { useSearchText } from "@/components/admin/content/use-search-text";
import {
	FilterBar,
	FilterChips,
	SearchField,
	SortSelect,
} from "@/components/admin/kit/controls";
import { Person } from "@/components/admin/kit/person";
import { EmptyState, Panel } from "@/components/admin/kit/surface";
import {
	IN_PLACE,
	useUrlFilters,
} from "@/components/admin/kit/use-url-filters";
import { QueryState, SkeletonList } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/format";

import { ReviewPills, VoteProgress, WORKSHOP_REVIEWS_KEY } from "./review-bits";
import { workshopReviewHref } from "./workshop-reviews-nav";

const FILTERS = [
	{ label: "Open", value: "open" },
	{ label: "Decided", value: "closed" },
] as const;

const KINDS = [
	{ label: "All kinds", value: "all" },
	...WORKSHOP_REVIEW_KINDS.map((value) => ({
		label: WORKSHOP_REVIEW_KIND_TEXT[value],
		value,
	})),
];

const SORTS: { label: string; value: StaffVoteSort }[] = [
	{ label: "Oldest first", value: "oldest" },
	{ label: "Newest first", value: "newest" },
];

/** Address-bar filters; defaults stay out of it. */
const DEFAULTS = { kind: "all", q: "", sort: "", status: "open" };

const EMPTY = {
	closed: {
		hint: "Votes appear here once staff or root decide them.",
		title: "No decided votes yet",
	},
	filtered: {
		hint: "Try another title, creator or kind.",
		title: "No vote matches",
	},
	open: {
		hint: "New Workshop submissions, missions and balance changes show up here for a staff vote.",
		title: "No open votes",
	},
};

/** Open votes (oldest first) or the latest decided ones, for every staff member. */
export function WorkshopReviewList() {
	const [filters, setFilters] = useUrlFilters(DEFAULTS, IN_PLACE);
	const status =
		STAFF_VOTE_STATUSES.find((s) => s === filters.status) ?? "open";
	const kind = WORKSHOP_REVIEW_KINDS.find((k) => k === filters.kind);
	// Open votes wait longest first; decided ones show the latest first.
	const usual: StaffVoteSort = status === "open" ? "oldest" : "newest";
	const sort = WORKSHOP_REVIEW_SORTS.find((s) => s === filters.sort) ?? usual;
	const q = filters.q.trim();
	const [search, setSearch] = useSearchText(q, (next) =>
		setFilters({ q: next })
	);
	const query = useQuery({
		queryFn: () =>
			api.get<WorkshopReviewListResponse>("/api/admin/workshop-reviews", {
				kind,
				q: q || undefined,
				sort,
				status,
			}),
		queryKey: [...WORKSHOP_REVIEWS_KEY, "list", status, kind, q, sort],
	});
	const items = query.data?.items ?? [];
	const empty = EMPTY[q || kind ? "filtered" : status];
	return (
		<div className="space-y-3">
			<FilterBar>
				<SearchField
					label="Search votes"
					onChange={setSearch}
					placeholder="Title or creator"
					value={search}
				/>
				<FilterChips
					label="Votes"
					onChange={(next) => setFilters({ sort: "", status: next })}
					options={FILTERS}
					value={status}
				/>
				<FilterChips
					label="Kind"
					onChange={(next) => setFilters({ kind: next })}
					options={KINDS}
					value={kind ?? "all"}
				/>
				<SortSelect
					label="Order"
					onChange={(next) => setFilters({ sort: next === usual ? "" : next })}
					options={SORTS}
					value={sort}
				/>
			</FilterBar>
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
					{items.map((review) => (
						<li key={review.id}>
							<ReviewRow review={review} />
						</li>
					))}
				</ul>
			</QueryState>
		</div>
	);
}

function ReviewRow({ review }: { review: WorkshopReviewSummary }) {
	const open = review.status === "open";
	const { creator } = review;
	return (
		<Panel className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem] md:items-start">
			<div className="grid min-w-0 gap-3">
				<ReviewPills review={review} />
				<p className="break-words font-medium">{review.title}</p>
				{creator ? (
					<Person
						avatar={creator.avatar}
						id={creator.id}
						name={creator.name}
						size="sm"
						steamId={creator.steamId}
					/>
				) : null}
				<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground text-xs">
					<RelativeTime date={review.createdAt} prefix="Opened" withTitle />
					{open ? (
						<span>Goes to root after {formatDate(review.dueAt)}</span>
					) : (
						<RelativeTime
							date={review.decidedAt ?? review.createdAt}
							prefix="Decided"
							withTitle
						/>
					)}
				</div>
			</div>
			<div className="grid gap-3">
				{open ? (
					<VoteProgress review={review} />
				) : (
					<p className="text-muted-foreground text-sm tabular-nums">
						{review.accept} to accept, {review.decline} to decline
					</p>
				)}
				<Link
					className="w-fit rounded-md font-medium text-brand-text text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
					href={workshopReviewHref(review.id)}
				>
					{review.canVote ? "Open and vote" : "Open"}
				</Link>
			</div>
		</Panel>
	);
}
