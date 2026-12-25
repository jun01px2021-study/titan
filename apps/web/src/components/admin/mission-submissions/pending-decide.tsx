"use client";

// The inside of a mission that waits (#2002): its map, waves and checks, the
// staff vote and the buttons. A file of its own, loaded once the list has a
// mission that waits: the list alone needs none of it.
import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

import { ReviewBody } from "@/components/admin/workshop-reviews/review-body";
import {
	ReviewLoaded,
	useReview,
} from "@/components/admin/workshop-reviews/review-query";
import { QueryError } from "@/components/site/query-state";

import { MissionReviewActions } from "./review-actions";
import { useSubmission } from "./submission-queries";

/* Reads the mission file itself: only for one without an open vote. */
const SubmissionFacts = dynamic(
	() => import("./submission-detail").then((m) => m.SubmissionFacts),
	{ loading: () => <Skeleton className="h-80 rounded-xl" /> }
);

/** All of the mission and its staff vote. */
export function PendingDecide({ id, seen }: { id: string; seen: boolean }) {
	const mission = useSubmission(id, undefined, seen);
	const review = useReview(mission.data?.staffReviewId ?? null);
	if (mission.isLoadingError) {
		return (
			<QueryError
				error={mission.error}
				onRetry={() => mission.refetch()}
				title="Couldn't load the mission"
			/>
		);
	}
	const { data: detail } = mission;
	if (!detail) {
		return <Skeleton className="h-80 rounded-xl" />;
	}
	if (detail.staffReviewId) {
		return (
			<ReviewLoaded query={review}>
				{(vote) => <ReviewBody review={vote} />}
			</ReviewLoaded>
		);
	}
	// Decided a moment ago, or its vote is not open: the rest is still here.
	return (
		<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8 [&_.bg-card]:bg-tint">
			<SubmissionFacts detail={detail} />
			<div className="grid min-w-0 gap-3">
				{detail.result === "pending" ? (
					<p className="text-sm">No staff vote is open on this mission.</p>
				) : null}
				<MissionReviewActions
					onChanged={() => mission.refetch()}
					submissionId={id}
				/>
			</div>
		</div>
	);
}
