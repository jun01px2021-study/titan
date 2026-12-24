"use client";

// The vote on a suggested change (#1870): how it stands, a button for each
// side, and what you voted in words.
import { Button } from "@hype/ui/components/button";
import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useVote, type VoteState } from "@/components/workshop/vote-control";

import { VoteSplit } from "./vote-split";

const MINE: Record<VoteState["myVote"], string | null> = {
	"-1": "You voted against it. Press Against again to take that back.",
	0: null,
	1: "You voted for it. Press For again to take that back.",
};

export function SuggestionVote({
	id,
	initial,
	own,
	signIn,
}: {
	id: string;
	initial: VoteState;
	/** The viewer's own suggestion: shown, not votable. */
	own: boolean;
	/** In place of the buttons, for somebody who is not signed in. */
	signIn?: ReactNode;
}) {
	const { cast, state } = useVote(
		id,
		initial,
		`/api/balance/suggestions/${id}/vote`
	);
	const mine = MINE[state.myVote];
	const buttons = (
		<div className="grid grid-cols-2 gap-2">
			<Button
				aria-pressed={state.myVote === 1}
				className="aria-pressed:bg-success/20 aria-pressed:text-success"
				onClick={() => cast(1)}
				variant="secondary"
			>
				<ThumbsUpIcon data-icon="inline-start" />
				For
			</Button>
			<Button
				aria-pressed={state.myVote === -1}
				className="aria-pressed:bg-destructive/15 aria-pressed:text-destructive"
				onClick={() => cast(-1)}
				variant="secondary"
			>
				<ThumbsDownIcon data-icon="inline-start" />
				Against
			</Button>
		</div>
	);
	return (
		<div className="grid gap-3">
			<VoteSplit downvotes={state.downvotes} upvotes={state.upvotes} />
			{own ? (
				<p className="text-muted-foreground text-xs">
					You cannot vote on your own suggestion.
				</p>
			) : (
				(signIn ?? buttons)
			)}
			{mine && !own ? (
				<p className="text-xs" role="status">
					{mine}
				</p>
			) : null}
		</div>
	);
}
