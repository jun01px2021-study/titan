"use client";

import type {
	WorkshopReviewDecideInput,
	WorkshopReviewDetail,
	WorkshopReviewVoteInput,
} from "@hype/contracts/workshop-reviews";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { STAFF_QUEUES_KEY } from "@/components/admin/admin-sidebar";
import {
	AnswerForm,
	type AnswerText,
} from "@/components/admin/kit/answer-form";
import { toastError } from "@/components/commerce/use-api-error";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import { WORKSHOP_REVIEWS_KEY } from "./review-bits";

/** Sends a vote or a decision, then shows where the vote stands now. */
function useAnswer<
	Body extends WorkshopReviewDecideInput | WorkshopReviewVoteInput,
>(
	review: WorkshopReviewDetail,
	path: "decide" | "vote",
	done: (next: WorkshopReviewDetail) => string
) {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	const detailKey = [...WORKSHOP_REVIEWS_KEY, "detail", review.id];
	return useMutation({
		mutationFn: (body: Body) =>
			api.post<WorkshopReviewDetail>(
				`/api/admin/workshop-reviews/${review.id}/${path}`,
				body,
				{ idempotencyKey: attempt.keyFor(body) }
			),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
			// It may have changed or closed since the page was read.
			queryClient.invalidateQueries({ queryKey: detailKey });
		},
		onSuccess: (next) => {
			attempt.reset();
			queryClient.setQueryData(detailKey, next);
			queryClient.invalidateQueries({
				queryKey: [...WORKSHOP_REVIEWS_KEY, "list"],
			});
			queryClient.invalidateQueries({ queryKey: STAFF_QUEUES_KEY });
			toast.success(done(next));
		},
	});
}

const VOTE_TEXT: AnswerText = {
	accept: "It goes live by itself as soon as enough staff accept it.",
	busy: "Voting…",
	decline: "It does not go live. Its creator is told.",
	hint: "Your vote and reason are shown to every staff member. You cannot change it later.",
	label: "Your vote",
	submit: "Send vote",
};

export function VoteForm({ review }: { review: WorkshopReviewDetail }) {
	const vote = useAnswer<WorkshopReviewVoteInput>(review, "vote", (next) =>
		next.status === "closed"
			? "Vote counted. Your vote decided it."
			: "Vote counted."
	);
	return (
		<AnswerForm
			blocked={review.blocked}
			onAnswer={(choice, reason) =>
				vote.mutate({ choice, reason, revision: review.revision })
			}
			pending={vote.isPending}
			text={VOTE_TEXT}
		/>
	);
}

const DECIDE_TEXT: AnswerText = {
	accept: "It goes live now.",
	busy: "Deciding…",
	decline: "It does not go live. Its creator is told.",
	hint: "The staff vote did not decide it in time. Every staff member gets an inbox notification with your reason.",
	label: "Decide as root",
	submit: "Decide",
};

/** Root ends a vote that ran out of time, or that nobody may vote on. */
export function DecideForm({ review }: { review: WorkshopReviewDetail }) {
	const decide = useAnswer<WorkshopReviewDecideInput>(
		review,
		"decide",
		(next) =>
			next.outcome === "accepted"
				? "Accepted. Staff were told."
				: "Declined. Staff were told."
	);
	return (
		<AnswerForm
			blocked={review.blocked}
			onAnswer={(choice, reason) =>
				decide.mutate({
					outcome: choice === "accept" ? "accepted" : "declined",
					reason,
					revision: review.revision,
				})
			}
			pending={decide.isPending}
			text={DECIDE_TEXT}
		/>
	);
}
