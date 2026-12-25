"use client";

// The staff vote on a change players voted for, on its own card (#2002): where
// it stands, Accept and Decline, and the reasons. It loads on screen.
import { sameAttributes } from "@hype/contracts/balance/changes";
import type { BalanceSuggestion } from "@hype/contracts/balance/suggestions";
import type {
	WorkshopReviewDetail,
	WorkshopReviewEdit,
	WorkshopReviewListResponse,
} from "@hype/contracts/workshop-reviews";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { useSeen } from "@/components/admin/kit/use-seen";
import { WORKSHOP_REVIEWS_KEY } from "@/components/admin/workshop-reviews/review-bits";
import {
	ReviewAnswer,
	ReviewChanged,
} from "@/components/admin/workshop-reviews/review-body";
import {
	ReviewLoaded,
	useReview,
} from "@/components/admin/workshop-reviews/review-query";
import { AttributeChanges } from "@/components/balance/attribute-changes-lazy";
import { QueryError } from "@/components/site/query-state";
import { api } from "@/lib/api-client";

interface VoteProps {
	suggestion: BalanceSuggestion;
}

/** The open vote on this suggestion; there is one at a time. */
const openVoteQuery = (subject: string) => ({
	queryFn: () =>
		api.get<WorkshopReviewListResponse>("/api/admin/workshop-reviews", {
			kind: "suggestion",
			status: "open",
			subject,
		}),
	queryKey: [...WORKSHOP_REVIEWS_KEY, "subject", subject],
});

export function SuggestionStaffVote({ suggestion }: VoteProps) {
	const { ref, seen } = useSeen<HTMLDivElement>();
	return (
		<div className="grid gap-3 border-t pt-3" ref={ref}>
			<h4 className="font-semibold text-sm">Staff vote</h4>
			<Vote seen={seen} suggestion={suggestion} />
		</div>
	);
}

function Vote({ seen, suggestion }: VoteProps & { seen: boolean }): ReactNode {
	const router = useRouter();
	const open = useQuery({ ...openVoteQuery(suggestion.id), enabled: seen });
	const review = useReview(open.data?.items[0]?.id ?? null);
	const closed = review.data?.status === "closed";
	useEffect(() => {
		// Decided: the list comes from the server and no longer has it here.
		if (closed) {
			router.refresh();
		}
	}, [closed, router]);
	if (open.isLoadingError) {
		return (
			<QueryError
				error={open.error}
				onRetry={() => open.refetch()}
				title="Couldn't load the staff vote"
			/>
		);
	}
	if (!open.data) {
		return <Skeleton className="h-80 rounded-xl" />;
	}
	if (open.data.items.length === 0) {
		return (
			<p className="text-muted-foreground text-sm">
				No staff vote is open on this change.
			</p>
		);
	}
	return (
		<ReviewLoaded query={review}>
			{(vote) => (
				<>
					<ReviewChanged review={vote} />
					<StaffValues review={vote} suggestion={suggestion} />
					<ReviewAnswer review={vote} />
				</>
			)}
		</ReviewLoaded>
	);
}

/** Staff set other values, or the weapon changed since it was suggested. */
export const isOtherChange = (
	edit: Pick<WorkshopReviewEdit, "after" | "before">,
	{ after, before }: Pick<BalanceSuggestion, "after" | "before">
): boolean =>
	!(sameAttributes(edit.after, after) && sameAttributes(edit.before, before));

/** What the vote is on, when it is not what the card above shows. */
function StaffValues({
	review: { creator, edits, proposedBy },
	suggestion,
}: VoteProps & {
	review: Pick<WorkshopReviewDetail, "creator" | "edits" | "proposedBy">;
}) {
	const [edit] = edits;
	return edit && isOtherChange(edit, suggestion) ? (
		<div className="grid gap-1 rounded-lg bg-tint p-3">
			<h5 className="font-medium text-sm">What staff vote on</h5>
			{proposedBy && proposedBy.id !== creator?.id ? (
				<p className="text-muted-foreground text-xs">
					Values set by {proposedBy.name}.
				</p>
			) : null}
			<AttributeChanges after={edit.after} before={edit.before} />
		</div>
	) : null;
}
