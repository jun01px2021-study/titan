import { sameAttributes } from "@hype/contracts/balance/changes";
import { isLineId } from "@hype/contracts/balance/lists";
import type { BalanceSuggestion } from "@hype/contracts/balance/suggestions";
import { Badge } from "@hype/ui/components/badge";
import { ClockIcon } from "lucide-react";
import type { ReactNode } from "react";

import { AttributeChanges } from "@/components/balance/attribute-changes";
import { WeaponStage } from "@/components/balance/weapon-tile";
import { PlayerRole } from "@/components/player/player-level";
import { RelativeTime } from "@/components/site/relative-time";
import { PlayerLink } from "@/components/social/profile-hover";

import { SuggestionVote } from "./suggestion-vote";
import { VoteSplit } from "./vote-split";

const STATUS: Record<
	BalanceSuggestion["status"],
	{
		label: string;
		variant: "default" | "destructive" | "outline" | "secondary";
	}
> = {
	accepted: { label: "Accepted", variant: "default" },
	declined: { label: "Declined by staff", variant: "destructive" },
	failed: { label: "Did not pass", variant: "outline" },
	open: { label: "Voting", variant: "secondary" },
	passed: { label: "Passed, waits for staff", variant: "default" },
	withdrawn: { label: "Taken back", variant: "outline" },
};

export function SuggestionStatus({
	status,
}: Pick<BalanceSuggestion, "status">) {
	const { label, variant } = STATUS[status];
	return <Badge variant={variant}>{label}</Badge>;
}

/** What the last edit replaced; nothing on one that was never edited. */
export function SuggestionEdited({
	suggestion: { after, edited, reason },
}: {
	suggestion: BalanceSuggestion;
}) {
	return edited ? (
		<div className="grid gap-1 rounded-lg bg-tint p-3">
			<h3 className="font-medium text-sm">
				<RelativeTime date={edited.at} prefix="Edited" />
			</h3>
			<p className="text-muted-foreground text-xs">
				The vote started again with this edit, and earlier votes were cleared.
			</p>
			{sameAttributes(edited.after, after) ? null : (
				<AttributeChanges after={after} before={edited.after} />
			)}
			{edited.reason === reason ? null : (
				<p className="break-words text-sm">Reason before: {edited.reason}</p>
			)}
		</div>
	) : null;
}

/** The vote itself while it runs, the result after it. */
export function SuggestionVotes({
	signIn,
	suggestion: { author, downvotes, id, myVote, status, upvotes },
	viewerId,
}: {
	/** In place of the buttons, for somebody who is not signed in. */
	signIn?: ReactNode;
	suggestion: BalanceSuggestion;
	viewerId: string | null;
}) {
	return status === "open" ? (
		<SuggestionVote
			id={id}
			initial={{ downvotes, myVote, upvotes }}
			own={viewerId === author.id}
			signIn={signIn}
		/>
	) : (
		<VoteSplit closed downvotes={downvotes} upvotes={upvotes} />
	);
}

/** How long the vote still runs, or where it ended. */
export function SuggestionState({
	suggestion: { closesAt, edited, status },
}: {
	suggestion: BalanceSuggestion;
}) {
	return (
		<span className="flex flex-wrap items-center gap-1">
			{status === "open" ? (
				<Badge variant="secondary">
					<ClockIcon data-icon="inline-start" />
					<RelativeTime date={closesAt} prefix="Vote ends" />
				</Badge>
			) : (
				<SuggestionStatus status={status} />
			)}
			{edited ? <Badge variant="outline">Edited</Badge> : null}
		</span>
	);
}

/** Who suggested it, and when its vote ended. A span: a page has it in its description. */
export function SuggestionByline({
	suggestion: { author, closesAt, decidedAt, status },
}: {
	suggestion: BalanceSuggestion;
}) {
	return (
		<span className="block min-w-0 break-words text-muted-foreground text-xs">
			By{" "}
			{author.steamId ? (
				<>
					<PlayerLink className="hover:underline" steamId={author.steamId}>
						{author.name}
					</PlayerLink>
					<PlayerRole
						className="ms-1 align-[-0.125em]"
						marks
						steamId={author.steamId}
					/>
				</>
			) : (
				author.name
			)}
			{status === "open" ? null : (
				<>
					{" · "}
					{decidedAt ? (
						<RelativeTime
							date={decidedAt}
							prefix={status === "withdrawn" ? "Taken back" : "Decided"}
						/>
					) : (
						<RelativeTime date={closesAt} prefix="Vote ended" />
					)}
				</>
			)}
		</span>
	);
}

/** Old and new values, and what staff put in instead when it differs. */
export function SuggestionValues({
	suggestion: { accepted, after, before },
}: {
	suggestion: BalanceSuggestion;
}) {
	return (
		<>
			<AttributeChanges after={after} before={before} />
			{accepted ? (
				<div className="grid gap-1 rounded-lg bg-tint p-3">
					<h3 className="font-medium text-sm">What staff put in the game</h3>
					<AttributeChanges after={accepted} before={before} />
				</div>
			) : null}
		</>
	);
}

/** One suggestion in a list: the change, the time left and the vote. */
export function SuggestionCard({
	actions,
	suggestion,
	title,
	viewerId,
}: {
	actions?: ReactNode;
	suggestion: BalanceSuggestion;
	/** The weapon's name, as a link to the suggestion. */
	title: ReactNode;
	viewerId: string | null;
}) {
	const { note, reason, weapon } = suggestion;
	return (
		<li className="flex min-w-0 flex-col gap-3 rounded-xl bg-card p-4">
			<div className="flex min-w-0 gap-3">
				{isLineId(weapon.id) ? null : (
					<WeaponStage
						className="size-20 shrink-0 rounded-lg p-1.5"
						id={weapon.id}
					/>
				)}
				<div className="grid min-w-0 flex-1 content-center gap-1.5">
					<h3 className="break-words font-semibold text-lg leading-tight">
						{title}
					</h3>
					<SuggestionState suggestion={suggestion} />
					<SuggestionByline suggestion={suggestion} />
				</div>
			</div>
			<SuggestionValues suggestion={suggestion} />
			<p className="break-words text-sm">{reason}</p>
			{note ? (
				<p className="break-words rounded-lg bg-tint px-3 py-2 text-sm">
					Staff: {note}
				</p>
			) : null}
			<div className="mt-auto pt-1">
				<SuggestionVotes suggestion={suggestion} viewerId={viewerId} />
			</div>
			{actions}
		</li>
	);
}
