"use client";

import { STAFF_VOTE_LIMITS } from "@hype/contracts/staff-votes";
import type {
	WorkshopReviewChoice,
	WorkshopReviewDecideInput,
	WorkshopReviewDetail,
	WorkshopReviewVoteInput,
} from "@hype/contracts/workshop-reviews";
import { Button } from "@hype/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { RadioGroup } from "@hype/ui/components/radio-group";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";

import { STAFF_QUEUES_KEY } from "@/components/admin/admin-sidebar";
import { VoteChoice } from "@/components/admin/kit/staff-vote";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { toastError } from "@/components/commerce/use-api-error";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import { WORKSHOP_REVIEWS_KEY } from "./review-bits";

const MIN = STAFF_VOTE_LIMITS.minReason;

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

interface FormText {
	/** Under "Accept". */
	accept: string;
	busy: string;
	decline: string;
	/** Under the title. */
	hint: string;
	label: string;
	submit: string;
	title: string;
}

/** Accept or decline, with a reason. */
function AnswerForm({
	blocked,
	onAnswer,
	pending,
	text,
}: {
	blocked: string | null;
	onAnswer: (choice: WorkshopReviewChoice, reason: string) => void;
	pending: boolean;
	text: FormText;
}) {
	const id = useId();
	const [picked, setPicked] = useState<WorkshopReviewChoice | null>(null);
	const [reason, setReason] = useState("");
	const trimmed = reason.trim();
	// It can get blocked while the form is open.
	const choice = blocked && picked === "accept" ? null : picked;
	const submit = (e: FormEvent) => {
		e.preventDefault();
		if (choice) {
			onAnswer(choice, trimmed);
		}
	};
	return (
		<Panel>
			<PanelTitle hint={text.hint} title={text.title} />
			<form className="mt-4 grid gap-4" onSubmit={submit}>
				<RadioGroup
					aria-label={text.label}
					onValueChange={(value) =>
						setPicked(value === "accept" ? "accept" : "decline")
					}
					value={choice}
				>
					<VoteChoice
						disabled={blocked !== null}
						id={`${id}-accept`}
						title="Accept"
						value="accept"
					>
						{blocked ?? text.accept}
					</VoteChoice>
					<VoteChoice id={`${id}-decline`} title="Decline" value="decline">
						{text.decline}
					</VoteChoice>
				</RadioGroup>
				<Field>
					<FieldLabel htmlFor={`${id}-reason`}>Reason</FieldLabel>
					<Textarea
						id={`${id}-reason`}
						maxLength={1000}
						minLength={MIN}
						onChange={(e) => setReason(e.target.value)}
						placeholder="What you checked and why"
						required
						value={reason}
					/>
					<FieldDescription>At least {MIN} characters.</FieldDescription>
				</Field>
				<div className="flex justify-end">
					<Button
						busy={pending}
						disabled={!choice || trimmed.length < MIN}
						type="submit"
					>
						{pending ? text.busy : text.submit}
					</Button>
				</div>
			</form>
		</Panel>
	);
}

const VOTE_TEXT: FormText = {
	accept: "It goes live by itself as soon as enough staff accept it.",
	busy: "Voting…",
	decline: "It does not go live. Its creator is told.",
	hint: "Your vote and reason are shown to every staff member. You cannot change it later.",
	label: "Your vote",
	submit: "Vote",
	title: "Your vote",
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

const DECIDE_TEXT: FormText = {
	accept: "It goes live now.",
	busy: "Deciding…",
	decline: "It does not go live. Its creator is told.",
	hint: "The staff vote did not decide it in time. Every staff member gets an inbox notification with your reason.",
	label: "Decision",
	submit: "Decide",
	title: "Decide as root",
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
