"use client";

import type { SetVoteResult, VoteValue } from "@hype/contracts/workshop-social";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import {
	skipToken,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { ArrowBigDownIcon, ArrowBigUpIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { Num } from "@/components/core/num";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { toastSignedOut } from "@/lib/signed-out";
import { socialErrorToast } from "./social-feedback";

export interface VoteState {
	downvotes: number;
	myVote: VoteValue;
	upvotes: number;
}

const OWN = "You cannot vote on your own submission";

/** Counters after the viewer's vote goes `from` → `to` (optimistic). */
function moved(state: VoteState, to: VoteValue): VoteState {
	const from = state.myVote;
	return {
		downvotes: Math.max(
			0,
			state.downvotes + (to === -1 ? 1 : 0) - (from === -1 ? 1 : 0)
		),
		myVote: to,
		upvotes: Math.max(
			0,
			state.upvotes + (to === 1 ? 1 : 0) - (from === 1 ? 1 : 0)
		),
	};
}

/** What every control of one vote on the page shows (#2015). */
interface SharedVote {
	/** The server's numbers it started from. */
	seen: string;
	state: VoteState;
}

const markOf = ({ downvotes, myVote, upvotes }: VoteState) =>
	`${myVote}:${upvotes}:${downvotes}`;

/**
 * The state of the vote saved at `path`, one for the page: a vote in a dialog
 * shows in the list behind it too. New numbers from the server (a refetch,
 * another page) replace it.
 */
function useSharedVote(path: string, initial: VoteState) {
	const client = useQueryClient();
	const queryKey = ["vote", path];
	const mark = markOf(initial);
	const start: SharedVote = { seen: mark, state: initial };
	const { data: shared = start } = useQuery<SharedVote>({
		initialData: start,
		queryFn: skipToken,
		queryKey,
		staleTime: Number.POSITIVE_INFINITY,
	});
	/** The numbers from the server that this control passed on. */
	const [passed, setPassed] = useState<string | null>(null);
	const isNew = passed !== mark && shared.seen !== mark;
	const write = (state: VoteState, seen: string) =>
		client.setQueryData<SharedVote>(queryKey, { seen, state });
	const pass = useEffectEvent(() => {
		if (isNew) {
			write(initial, mark);
		}
		setPassed(mark);
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: once for each set of numbers.
	useEffect(() => pass(), [mark, path]);
	return {
		setState: (state: VoteState) => write(state, isNew ? mark : shared.seen),
		state: isNew ? initial : shared.state,
	};
}

/**
 * The viewer's vote on a submission: saved with an idempotent
 * PUT { value }, shown at once and rolled back if the server refuses.
 * Pressing the arrow that is already pressed takes the vote back.
 */
export function useVote(
	submissionId: string,
	initial: VoteState,
	path = `/api/workshop/submissions/${submissionId}/vote`
) {
	const { data: me } = useMe();
	const { setState, state } = useSharedVote(path, initial);
	const mutation = useMutation({
		mutationFn: (value: VoteValue) => api.put<SetVoteResult>(path, { value }),
		onError: (error, _value, previous) => {
			if (previous) {
				setState(previous as VoteState);
			}
			socialErrorToast(error);
		},
		onMutate: (value) => {
			const previous = state;
			setState(moved(state, value));
			return previous;
		},
		onSuccess: (data) =>
			setState({
				downvotes: data.downvotes,
				myVote: data.myVote,
				upvotes: data.upvotes,
			}),
	});
	const cast = (value: 1 | -1) => {
		if (!me) {
			toastSignedOut();
			return;
		}
		// Not disabled while saving (the button keeps focus): one at a time.
		if (!mutation.isPending) {
			mutation.mutate(state.myVote === value ? 0 : value);
		}
	};
	return { cast, state };
}

/**
 * Up arrow, score, down arrow. The pressed arrow is filled and tinted
 * (success for up, destructive for down) and says so with `aria-pressed`,
 * so the state never depends on colour alone.
 */
export function VoteControl({
	submissionId,
	initial,
	own = false,
	ownText = OWN,
	path,
	className,
}: {
	submissionId: string;
	initial: VoteState;
	/** The viewer's own submission: shown, not votable. */
	own?: boolean;
	/** Why the arrows of an own one do nothing. */
	ownText?: string;
	/** Where the vote is saved, when it is not on a submission. */
	path?: string;
	className?: string;
}) {
	const { cast, state } = useVote(submissionId, initial, path);
	const score = state.upvotes - state.downvotes;
	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend to a three-control pill
		<div
			aria-label={`Votes: ${formatNumber(state.upvotes)} up, ${formatNumber(state.downvotes)} down`}
			className={cn("inline-flex items-center rounded-lg bg-tint", className)}
			role="group"
		>
			<Button
				aria-label="Upvote"
				aria-pressed={state.myVote === 1}
				className="aria-pressed:bg-success/15 aria-pressed:text-success"
				disabled={own}
				onClick={() => cast(1)}
				size="icon-sm"
				title={own ? ownText : undefined}
				variant="ghost"
			>
				<ArrowBigUpIcon
					className={cn("size-4", state.myVote === 1 && "fill-current")}
				/>
			</Button>
			<span
				className={cn(
					"min-w-7 px-0.5 text-center font-semibold text-sm tabular-nums",
					state.myVote === 1 && "text-success",
					state.myVote === -1 && "text-destructive"
				)}
				title={`${formatNumber(score)} points`}
			>
				<Num value={score} />
			</span>
			<Button
				aria-label="Downvote"
				aria-pressed={state.myVote === -1}
				className="aria-pressed:bg-destructive/15 aria-pressed:text-destructive"
				disabled={own}
				onClick={() => cast(-1)}
				size="icon-sm"
				title={own ? ownText : undefined}
				variant="ghost"
			>
				<ArrowBigDownIcon
					className={cn("size-4", state.myVote === -1 && "fill-current")}
				/>
			</Button>
		</div>
	);
}
