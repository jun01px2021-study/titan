"use client";

// A mission that waits, ready to read and answer in the list (#2002): its map,
// waves and checks, what its maker wrote, the staff vote, and the buttons to
// set where it plays, test it or ask for changes. It loads on screen.
import type { MissionSubmissionRow } from "@hype/contracts/mission-submissions";
import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

import { Panel } from "@/components/admin/kit/surface";
import { useSeen } from "@/components/admin/kit/use-seen";
import { ReviewBody } from "@/components/admin/workshop-reviews/review-body";
import {
	ReviewLoaded,
	useReview,
} from "@/components/admin/workshop-reviews/review-query";
import { QueryError } from "@/components/site/query-state";

import { MissionHead, MissionMaker } from "./mission-head";
import { MissionReviewActions } from "./review-actions";
import { useSubmission } from "./submission-queries";

/* Reads the mission file itself: only for one without an open vote. */
const SubmissionFacts = dynamic(
	() => import("./submission-detail").then((m) => m.SubmissionFacts),
	{ loading: () => <Skeleton className="h-80 rounded-xl" /> }
);

export function PendingMission({ row }: { row: MissionSubmissionRow }) {
	const { ref, seen } = useSeen<HTMLDivElement>();
	return (
		<div ref={ref}>
			<Panel className="grid gap-5">
				<div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
					<MissionHead row={row} />
					<MissionMaker row={row} />
				</div>
				<Decide id={row.id} seen={seen} />
			</Panel>
		</div>
	);
}

/** All of the mission and its staff vote. */
function Decide({ id, seen }: { id: string; seen: boolean }) {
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
