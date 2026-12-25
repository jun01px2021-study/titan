"use client";

import type { StaffVotePerson } from "@hype/contracts/staff-votes";

import { FoldSection } from "./case-card";
import { Person } from "./person";
import { StaffTime } from "./staff-time";
import { StillToVote } from "./staff-vote";
import { StatusPill, type Tone } from "./status-pill";

export interface CastVote {
	/** What they voted for, in a word. */
	choice: string;
	createdAt: string;
	/** More about the choice. */
	note?: string | null;
	reason: string;
	tone: Tone;
	voter: StaffVotePerson;
}

/** Every vote of a staff vote with its reason, and who still has to vote. */
export function CastVotes({
	open,
	votes,
	waitingOn,
}: {
	/** The votes stand open from the start. */
	open: boolean;
	votes: readonly CastVote[];
	waitingOn: StaffVotePerson[];
}) {
	return (
		<FoldSection open={open} title={`Votes and reasons (${votes.length})`}>
			{votes.length === 0 ? (
				<p className="text-muted-foreground text-sm">No votes yet.</p>
			) : (
				<ul className="grid gap-3">
					{votes.map(({ choice, createdAt, note, reason, tone, voter }) => (
						<li className="grid gap-2 rounded-lg bg-tint p-3" key={voter.id}>
							<Person
								avatar={voter.avatar}
								id={voter.id}
								name={voter.name}
								size="sm"
								steamId={voter.steamId}
							/>
							<span className="flex flex-wrap items-center gap-x-3 gap-y-1">
								<StatusPill tone={tone}>{choice}</StatusPill>
								{note ? (
									<span className="text-muted-foreground text-xs">{note}</span>
								) : null}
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
		</FoldSection>
	);
}

/** How it ended, in the words of whoever ended it. */
export function ClosingNote({
	by,
	note,
}: {
	by: StaffVotePerson | null;
	note: string | null;
}) {
	return note ? (
		<p className="whitespace-pre-wrap break-words text-sm">
			{by ? <span className="text-muted-foreground">{by.name}: </span> : null}
			{note}
		</p>
	) : null;
}
