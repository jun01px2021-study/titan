"use client";

import type {
	WorkshopReviewDetail,
	WorkshopReviewSummary,
} from "@hype/contracts/workshop-reviews";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

import { Person } from "@/components/admin/kit/person";
import { Panel } from "@/components/admin/kit/surface";
import { QueryError } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { useOnScreen } from "@/hooks/use-on-screen";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/format";

import { ReviewPills, WORKSHOP_REVIEWS_KEY } from "./review-bits";
import { ReviewBody } from "./review-body";
import { workshopReviewHref } from "./workshop-reviews-nav";

/** One vote; the list and its own page share the copy. */
export const reviewQuery = (id: string) => ({
	queryFn: () =>
		api.get<WorkshopReviewDetail>(`/api/admin/workshop-reviews/${id}`),
	queryKey: [...WORKSHOP_REVIEWS_KEY, "detail", id],
});

/**
 * A vote in the list, ready to read and answer. What it is about loads when
 * the card comes on screen, so a long list opens as fast as a short one.
 */
export function ReviewCard({ review }: { review: WorkshopReviewSummary }) {
	const { onScreen, ref } = useOnScreen<HTMLDivElement>();
	const [seen, setSeen] = useState(false);
	if (onScreen && !seen) {
		setSeen(true);
	}
	const query = useQuery({ ...reviewQuery(review.id), enabled: seen });
	return (
		<div ref={ref}>
			<Panel className="grid gap-5">
				<Head review={query.data ?? review} />
				{query.data ? <ReviewBody review={query.data} /> : null}
				{query.isLoadingError ? (
					<QueryError
						error={query.error}
						onRetry={() => query.refetch()}
						title="Couldn't load this vote"
					/>
				) : null}
				{query.isPending ? <Skeleton className="h-80 rounded-xl" /> : null}
			</Panel>
		</div>
	);
}

/** What it is, who made it, and how long it waits. */
function Head({ review }: { review: WorkshopReviewSummary }) {
	const { creator } = review;
	return (
		<div className="grid min-w-0 gap-3">
			<ReviewPills review={review} />
			<h2 className="break-words font-semibold text-lg leading-tight">
				<Link
					className="rounded-md underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
					href={workshopReviewHref(review.id)}
				>
					{review.title}
				</Link>
			</h2>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground text-xs">
				{creator ? (
					<Person
						avatar={creator.avatar}
						className="text-foreground text-sm"
						id={creator.id}
						name={creator.name}
						size="sm"
						steamId={creator.steamId}
					/>
				) : null}
				<RelativeTime date={review.createdAt} prefix="Opened" withTitle />
				{review.status === "open" ? (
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
	);
}
