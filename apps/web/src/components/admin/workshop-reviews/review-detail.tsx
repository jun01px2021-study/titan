"use client";

import type {
	WorkshopReviewDetail,
	WorkshopReviewLine,
} from "@hype/contracts/workshop-reviews";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";

import { Person } from "@/components/admin/kit/person";
import { StaffTime } from "@/components/admin/kit/staff-time";
import { StillToVote } from "@/components/admin/kit/staff-vote";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { PageHeader } from "@/components/site/page-header";
import { api } from "@/lib/api-client";
import { formatDate, formatDateTime } from "@/lib/format";

import { ReviewPills, VoteProgress, WORKSHOP_REVIEWS_KEY } from "./review-bits";
import { DecideForm, VoteForm } from "./review-forms";

/** One vote: what goes live, every vote and reason, and the forms. */
export function WorkshopReviewDetailView({
	initial,
}: {
	initial: WorkshopReviewDetail;
}) {
	const { data } = useQuery({
		initialData: initial,
		queryFn: () =>
			api.get<WorkshopReviewDetail>(
				`/api/admin/workshop-reviews/${initial.id}`
			),
		queryKey: [...WORKSHOP_REVIEWS_KEY, "detail", initial.id],
	});
	const review = data ?? initial;
	const open = review.status === "open";
	return (
		<>
			<PageHeader
				badge={<ReviewPills review={review} />}
				description={
					open
						? `Opened ${formatDate(review.createdAt)}. Goes to root if still open after ${formatDate(review.dueAt)}; nothing goes live meanwhile.`
						: `Decided ${formatDate(review.decidedAt ?? review.createdAt)}.`
				}
				title={review.title}
			/>
			<div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
				<div className="grid min-w-0 gap-5">
					<ProposalPanel review={review} />
					<VotesPanel review={review} />
				</div>
				<div className="grid gap-5">
					<Panel>
						<PanelTitle title={open ? "The vote so far" : "Result"} />
						<VoteProgress className="mt-4" review={review} />
						{review.closingNote ? (
							<p className="mt-4 break-words text-sm">
								<span className="text-muted-foreground">
									{review.decidedBy ? `${review.decidedBy.name}: ` : ""}
								</span>
								{review.closingNote}
							</p>
						) : null}
						<StillToVote people={review.waitingOn} />
					</Panel>
					{open && review.mine ? (
						<Panel>
							<PanelTitle
								hint="You made this, so other staff decide. You cannot vote on it, whatever your role."
								title="This one is yours"
							/>
						</Panel>
					) : null}
					{/* A new version of the proposal is a new question. */}
					{review.canVote ? (
						<VoteForm key={`vote-${review.revision}`} review={review} />
					) : null}
					{review.canDecide ? (
						<DecideForm key={`decide-${review.revision}`} review={review} />
					) : null}
				</div>
			</div>
		</>
	);
}

function ProposalPanel({ review }: { review: WorkshopReviewDetail }) {
	const { creator, playerVote, proposedBy } = review;
	const open = review.status === "open";
	return (
		<Panel>
			<PanelTitle
				actions={
					review.subjectHref ? (
						<Link
							className="rounded-md font-medium text-brand-text text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
							href={review.subjectHref as Route}
						>
							See it in full
						</Link>
					) : null
				}
				title={open ? "What goes live" : "What was voted on"}
			/>
			{open && review.blocked ? (
				<p className="mt-4 rounded-lg bg-warning/15 px-3 py-2 text-sm">
					{review.blocked}
				</p>
			) : null}
			{review.changedAt ? (
				<p className="mt-4 rounded-lg bg-tint px-3 py-2 text-sm">
					Changed {formatDateTime(review.changedAt)}, which cleared the earlier
					votes.{review.changeNote ? ` ${review.changeNote}` : ""}
				</p>
			) : null}
			<div className="mt-4 grid gap-4 sm:grid-cols-2">
				{creator ? (
					<Person
						avatar={creator.avatar}
						id={creator.id}
						name={creator.name}
						steamId={creator.steamId}
						sub="Made it"
					/>
				) : null}
				{proposedBy && proposedBy.id !== creator?.id ? (
					<Person
						avatar={proposedBy.avatar}
						id={proposedBy.id}
						name={proposedBy.name}
						steamId={proposedBy.steamId}
						sub="Set what goes live"
					/>
				) : null}
			</div>
			{review.note ? (
				<p className="mt-4 whitespace-pre-wrap break-words rounded-lg bg-tint p-3 text-sm">
					{review.note}
				</p>
			) : null}
			{review.lines.length > 0 ? <Lines lines={review.lines} /> : null}
			{playerVote ? (
				<p className="mt-4 text-muted-foreground text-sm tabular-nums">
					Players voted {playerVote.up} for and {playerVote.down} against.
				</p>
			) : null}
		</Panel>
	);
}

/** Each value that goes live, with the one it takes the place of. */
function Lines({ lines }: { lines: WorkshopReviewLine[] }) {
	return (
		<dl className="mt-4 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-y-3">
			{lines.map((line) => (
				<div className="contents" key={`${line.label}: ${line.value}`}>
					<dt className="break-words text-muted-foreground">{line.label}</dt>
					<dd className="whitespace-pre-wrap break-words max-sm:mb-2">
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

function VotesPanel({ review }: { review: WorkshopReviewDetail }) {
	return (
		<Panel>
			<PanelTitle
				hint="Every vote and its reason is open to all staff."
				title={`Votes (${review.votes.length})`}
			/>
			{review.votes.length === 0 ? (
				<p className="mt-4 text-muted-foreground text-sm">No votes yet.</p>
			) : (
				<ul className="mt-4 grid gap-3">
					{review.votes.map(({ choice, createdAt, reason, voter }) => (
						<li className="grid gap-2 rounded-lg bg-tint p-3" key={voter.id}>
							<div className="flex flex-wrap items-center justify-between gap-2">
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
							</div>
							<p className="whitespace-pre-wrap break-words text-sm">
								{reason}
							</p>
						</li>
					))}
				</ul>
			)}
		</Panel>
	);
}
