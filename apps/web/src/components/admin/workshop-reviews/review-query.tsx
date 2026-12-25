"use client";

// One staff vote as every page reads it: the list, its own page, and the pages
// of what it is about, which show the vote in place (#2002).
import type { WorkshopReviewDetail } from "@hype/contracts/workshop-reviews";
import { Skeleton } from "@hype/ui/components/skeleton";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { QueryError } from "@/components/site/query-state";
import { api } from "@/lib/api-client";

import { WORKSHOP_REVIEWS_KEY } from "./review-bits";

/** All pages share the copy, so a vote shows on each of them. */
export const reviewQuery = (id: string) => ({
	queryFn: () =>
		api.get<WorkshopReviewDetail>(`/api/admin/workshop-reviews/${id}`),
	queryKey: [...WORKSHOP_REVIEWS_KEY, "detail", id],
});

/** The vote with this id; null loads nothing. */
export const useReview = (id: string | null) =>
	useQuery({ ...reviewQuery(id ?? ""), enabled: id !== null });

/** The vote once it is there, or what stands in for it. */
export function ReviewLoaded({
	children,
	query,
}: {
	children: (review: WorkshopReviewDetail) => ReactNode;
	query: UseQueryResult<WorkshopReviewDetail>;
}) {
	if (query.data) {
		return children(query.data);
	}
	return query.isLoadingError ? (
		<QueryError
			error={query.error}
			onRetry={() => query.refetch()}
			title="Couldn't load this vote"
		/>
	) : (
		<Skeleton className="h-80 rounded-xl" />
	);
}
