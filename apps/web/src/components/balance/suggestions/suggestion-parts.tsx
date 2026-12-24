import { sameAttributes } from "@hype/contracts/balance/changes";
import type { BalanceSuggestion } from "@hype/contracts/balance/suggestions";
import { Badge } from "@hype/ui/components/badge";
import type { ReactNode } from "react";

import { AttributeChanges } from "@/components/balance/attribute-changes";
import { WeaponTile } from "@/components/balance/weapon-tile";
import { PlayerRole } from "@/components/player/player-level";
import { RelativeTime } from "@/components/site/relative-time";
import { PlayerLink } from "@/components/social/profile-hover";
import { VoteControl } from "@/components/workshop/vote-control";
import { formatNumber } from "@/lib/format";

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

/** The arrows while the vote runs, the result after it. */
export function SuggestionVotes({
	suggestion: { author, downvotes, id, myVote, status, upvotes },
	viewerId,
}: {
	suggestion: BalanceSuggestion;
	viewerId: string | null;
}) {
	return status === "open" ? (
		<VoteControl
			initial={{ downvotes, myVote, upvotes }}
			own={viewerId === author.id}
			ownText="You cannot vote on your own suggestion"
			path={`/api/balance/suggestions/${id}/vote`}
			submissionId={id}
		/>
	) : (
		<p className="text-muted-foreground text-sm tabular-nums">
			{formatNumber(upvotes)} for, {formatNumber(downvotes)} against
		</p>
	);
}

/** Who suggested it, and when its vote ends or ended. */
export function SuggestionByline({
	suggestion: { author, closesAt, decidedAt, status },
}: {
	suggestion: BalanceSuggestion;
}) {
	return (
		<p className="text-muted-foreground text-xs">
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
			{" · "}
			{decidedAt ? (
				<RelativeTime
					date={decidedAt}
					prefix={status === "withdrawn" ? "Taken back" : "Decided"}
				/>
			) : (
				<RelativeTime
					date={closesAt}
					prefix={status === "open" ? "Vote ends" : "Vote ended"}
				/>
			)}
		</p>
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

/** One suggestion in a list. */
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
	return (
		<li className="flex min-w-0 flex-col gap-3 rounded-xl bg-card p-4">
			<div className="flex items-start justify-between gap-3">
				<div className="flex min-w-0 items-center gap-3">
					<WeaponTile id={suggestion.weapon.id} />
					<div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
						<h2 className="min-w-0 break-words font-medium">{title}</h2>
						<SuggestionStatus status={suggestion.status} />
						{suggestion.edited ? <Badge variant="outline">Edited</Badge> : null}
					</div>
				</div>
				<SuggestionVotes suggestion={suggestion} viewerId={viewerId} />
			</div>
			<SuggestionValues suggestion={suggestion} />
			<p className="break-words text-sm">{suggestion.reason}</p>
			{suggestion.note ? (
				<p className="break-words rounded-lg bg-tint px-3 py-2 text-sm">
					Staff: {suggestion.note}
				</p>
			) : null}
			<SuggestionByline suggestion={suggestion} />
			{actions}
		</li>
	);
}
