"use client";

import { type BanReviewDetail, banLiftText } from "@hype/contracts/ban-reviews";

import { CastVotes, ClosingNote } from "@/components/admin/kit/cast-votes";

import { VoteProgress } from "./review-bits";
import { DecideForm, VoteForm } from "./review-forms";

/** Where the vote on a ban stands, the buttons, and every vote with its reason. */
export function BanVote({
	review,
	root,
	votesOpen = false,
}: {
	review: BanReviewDetail;
	/** Root may end the vote here. */
	root: boolean;
	/** The votes and reasons stand open from the start. */
	votesOpen?: boolean;
}) {
	const { canVote, falseBan, myVote, required, votes, waitingOn } = review;
	const open = review.status === "open";
	const liftedAs = banLiftText(falseBan);
	return (
		<>
			<VoteProgress review={review} />
			{liftedAs ? <p className="font-medium text-sm">{liftedAs}</p> : null}
			<ClosingNote by={review.decidedBy} note={review.closingNote} />
			{open && required > 0 && !(canVote || myVote) ? (
				<p className="rounded-lg bg-tint px-3 py-2 text-sm">
					You can't vote on this case: you issued the ban, asked for the unban,
					or joined staff after it opened.
				</p>
			) : null}
			{canVote ? <VoteForm review={review} /> : null}
			{open && root ? <DecideForm review={review} /> : null}
			<CastVotes
				open={votesOpen}
				votes={votes.map((vote) => ({
					...vote,
					choice: vote.choice === "lift" ? "Lift" : "Keep",
					note: banLiftText(vote.falseBan),
					tone: vote.choice === "lift" ? "good" : "bad",
				}))}
				waitingOn={waitingOn}
			/>
		</>
	);
}
