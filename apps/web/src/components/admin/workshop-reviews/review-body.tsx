"use client";

// One staff vote in full: what goes live, where the vote stands and the
// buttons. The list and the page of one vote show the same thing (#2002).
import type {
	WorkshopReviewDetail,
	WorkshopReviewLine,
} from "@hype/contracts/workshop-reviews";
import { Button } from "@hype/ui/components/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@hype/ui/components/collapsible";
import { Skeleton } from "@hype/ui/components/skeleton";
import { ChevronDownIcon } from "lucide-react";
import dynamic from "next/dynamic";

import { Person } from "@/components/admin/kit/person";
import { StaffTime } from "@/components/admin/kit/staff-time";
import { StillToVote } from "@/components/admin/kit/staff-vote";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { formatDateTime } from "@/lib/format";

import { VoteProgress } from "./review-bits";
import { DecideForm, VoteForm } from "./review-forms";

/* The parts of the Workshop and the balance pages: not in the list's code. */
const ReviewPreview = dynamic(
	() => import("./review-preview").then((m) => m.ReviewPreview),
	{ loading: () => <Skeleton className="h-64 rounded-xl" /> }
);

export function ReviewBody({
	review,
	votesOpen = false,
}: {
	review: WorkshopReviewDetail;
	/** The votes and reasons stand open from the start. */
	votesOpen?: boolean;
}) {
	return (
		<div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
			<div className="grid min-w-0 content-start gap-5">
				{review.changedAt ? (
					<p className="break-words rounded-lg bg-tint px-3 py-2 text-sm">
						Changed {formatDateTime(review.changedAt)}, which cleared the
						earlier votes.{review.changeNote ? ` ${review.changeNote}` : ""}
					</p>
				) : null}
				<ReviewPreview review={review} />
				{review.note ? (
					<p className="whitespace-pre-wrap break-words rounded-lg bg-tint p-3 text-sm">
						{review.note}
					</p>
				) : null}
			</div>
			<div className="grid min-w-0 content-start gap-4 lg:sticky lg:top-20 lg:self-start">
				<Facts review={review} />
				<VoteProgress review={review} />
				{review.closingNote ? (
					<p className="break-words text-sm">
						<span className="text-muted-foreground">
							{review.decidedBy ? `${review.decidedBy.name}: ` : ""}
						</span>
						{review.closingNote}
					</p>
				) : null}
				<YourAnswer review={review} />
				<Votes open={votesOpen} review={review} />
			</div>
		</div>
	);
}

/** What the picture does not say: price, place, and what players think. */
function Facts({ review }: { review: WorkshopReviewDetail }) {
	const { creator, edits, lines, playerVote, proposedBy } = review;
	return (
		<>
			{proposedBy && proposedBy.id !== creator?.id ? (
				<Person
					avatar={proposedBy.avatar}
					id={proposedBy.id}
					name={proposedBy.name}
					steamId={proposedBy.steamId}
					sub="Set what goes live"
				/>
			) : null}
			{/* A balance change shows its values as stats already. */}
			{lines.length > 0 && edits.length === 0 ? <Lines lines={lines} /> : null}
			{playerVote ? (
				<p className="text-muted-foreground text-sm tabular-nums">
					Players voted {playerVote.up} for and {playerVote.down} against.
				</p>
			) : null}
		</>
	);
}

/** Each value that goes live, with the one it takes the place of. */
function Lines({ lines }: { lines: WorkshopReviewLine[] }) {
	return (
		<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
			{lines.map((line) => (
				<div className="contents" key={`${line.label}: ${line.value}`}>
					<dt className="max-w-32 break-words text-muted-foreground">
						{line.label}
					</dt>
					<dd className="whitespace-pre-wrap break-words">
						{line.before === null ? null : (
							<>
								<span className="sr-only">Before: </span>
								<del className="text-muted-foreground">{line.before}</del>
								<span className="sr-only">, after: </span>{" "}
							</>
						)}
						{line.value}
					</dd>
				</div>
			))}
		</dl>
	);
}

/** The buttons of whoever may answer, or why the viewer has none. */
function YourAnswer({ review }: { review: WorkshopReviewDetail }) {
	const { blocked, canDecide, canVote, mine, revision, status } = review;
	const open = status === "open";
	return (
		<>
			{open && blocked ? (
				<p className="break-words rounded-lg bg-warning/15 px-3 py-2 text-sm">
					{blocked}
				</p>
			) : null}
			{open && mine ? (
				<div className="rounded-lg bg-tint px-3 py-2 text-sm">
					<p className="font-medium">This one is yours</p>
					<p className="text-muted-foreground">
						You made this, so other staff decide. You cannot vote on it,
						whatever your role.
					</p>
				</div>
			) : null}
			{/* A new version of the proposal is a new question. */}
			{canVote ? <VoteForm key={`vote-${revision}`} review={review} /> : null}
			{canDecide ? (
				<DecideForm key={`decide-${revision}`} review={review} />
			) : null}
		</>
	);
}

/** Every vote with its reason, and who still has to vote. */
function Votes({
	open,
	review: { votes, waitingOn },
}: {
	open: boolean;
	review: WorkshopReviewDetail;
}) {
	return (
		<Collapsible defaultOpen={open}>
			<CollapsibleTrigger
				render={
					<Button className="group -ml-2.5 w-fit" size="sm" variant="ghost" />
				}
			>
				Votes and reasons ({votes.length})
				<ChevronDownIcon
					aria-hidden
					className="transition-transform group-data-[panel-open]:rotate-180 motion-reduce:transition-none"
				/>
			</CollapsibleTrigger>
			<CollapsibleContent>
				{votes.length === 0 ? (
					<p className="mt-2 text-muted-foreground text-sm">No votes yet.</p>
				) : (
					<ul className="mt-2 grid gap-3">
						{votes.map(({ choice, createdAt, reason, voter }) => (
							<li className="grid gap-2 rounded-lg bg-tint p-3" key={voter.id}>
								<Person
									avatar={voter.avatar}
									id={voter.id}
									name={voter.name}
									size="sm"
									steamId={voter.steamId}
								/>
								<span className="flex flex-wrap items-center gap-x-3 gap-y-1">
									<StatusPill tone={choice === "accept" ? "good" : "bad"}>
										{choice === "accept" ? "Accept" : "Decline"}
									</StatusPill>
									<StaffTime
										className="text-muted-foreground text-xs"
										date={createdAt}
										relative={false}
									/>
								</span>
								<p className="whitespace-pre-wrap break-words text-sm">
									{reason}
								</p>
							</li>
						))}
					</ul>
				)}
				<StillToVote people={waitingOn} />
			</CollapsibleContent>
		</Collapsible>
	);
}
