"use client";

import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@hype/ui/components/collapsible";
import { Progress } from "@hype/ui/components/progress";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";
import { cn } from "@hype/ui/lib/utils";
import {
	CheckIcon,
	ChevronDownIcon,
	ClockIcon,
	LockIcon,
	PinIcon,
	TrophyIcon,
} from "lucide-react";
import { Num } from "@/components/core/num";
import { Highlight } from "@/components/site/highlight";
import { RelativeTime } from "@/components/site/relative-time";

import type { SetTab } from "./hub-parts";
import { RewardList } from "./reward-tile";
import type { HubChallenge, HubSet } from "./types";
import { UserChip } from "./user-chip";
import { formatDateTime } from "./utils";

export interface SetActions {
	onLeaderboard: (type: "challenge" | "set", id: string) => void;
}

const natural = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Steps in reading order ("Wave 2" before "Wave 10"), locked ones last. */
export function stepOrder(challenges: HubChallenge[]): HubChallenge[] {
	return [...challenges].sort((a, b) => {
		if (a.locked !== b.locked) {
			return a.locked ? 1 : -1;
		}
		if (a.locked) {
			return (a.unlockAt ?? "~").localeCompare(b.unlockAt ?? "~");
		}
		return natural.compare(a.name ?? "", b.name ?? "");
	});
}

function ExpiryNote({ expiresAt }: { expiresAt: string | null }) {
	if (!expiresAt) {
		return null;
	}
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<span className="inline-flex items-center gap-1 text-amber-600 text-xs dark:text-amber-400" />
				}
			>
				<ClockIcon className="size-3" />
				Expires <RelativeTime date={expiresAt} />
			</TooltipTrigger>
			<TooltipContent>{formatDateTime(expiresAt)}</TooltipContent>
		</Tooltip>
	);
}

function ChallengeRow({
	challenge,
	counting,
	onLeaderboard,
}: {
	challenge: HubChallenge;
	/** False while the whole set waits for another set. */
	counting: boolean;
	onLeaderboard: SetActions["onLeaderboard"];
}) {
	if (challenge.locked) {
		return (
			<li className="flex items-center gap-2 rounded-md border border-dashed px-3 py-2.5">
				<LockIcon
					aria-hidden="true"
					className="size-3.5 shrink-0 text-muted-foreground"
				/>
				<div className="min-w-0">
					<p className="font-medium text-sm">Locked step</p>
					<p className="text-muted-foreground text-xs">
						{challenge.unlockAt ? (
							<>
								Unlocks <RelativeTime date={challenge.unlockAt} />
							</>
						) : (
							"Not scheduled to unlock"
						)}
					</p>
				</div>
			</li>
		);
	}
	const points = challenge.points ?? 0;
	const progress = Math.min(points, challenge.progress);
	const done =
		challenge.status === "completed" || (points > 0 && progress >= points);
	const pct = points > 0 ? Math.min(100, (progress / points) * 100) : 0;
	return (
		<li
			className={cn(
				"rounded-md border px-3 py-2.5",
				done && "border-emerald-500/30 bg-emerald-500/5"
			)}
		>
			<Collapsible>
				<CollapsibleTrigger className="flex w-full items-start gap-3 text-left">
					<div className="min-w-0 flex-1">
						<p className="flex items-center gap-1.5 font-medium text-sm">
							{done ? (
								<CheckIcon
									aria-label="Done"
									className="size-3.5 text-emerald-500"
								/>
							) : null}
							{challenge.pinned ? (
								<PinIcon className="size-3.5 text-muted-foreground" />
							) : null}
							{challenge.name}
						</p>
						{challenge.description ? (
							<p className="whitespace-pre-line text-muted-foreground text-xs">
								{challenge.description}
							</p>
						) : null}
					</div>
					<span className="shrink-0 font-mono text-muted-foreground text-xs tabular-nums">
						<Num value={progress} />/<Num value={points} />
					</span>
				</CollapsibleTrigger>
				{counting && !done ? (
					<Progress
						aria-label="Contract progress"
						className="mt-2 max-w-xs"
						value={pct}
					/>
				) : null}
				<CollapsibleContent className="space-y-2 pt-3">
					<p className="text-muted-foreground text-xs">
						{done
							? "You received these rewards from completing this contract:"
							: "Finish this contract to receive these rewards:"}
					</p>
					<RewardList rewards={challenge.rewards} />
					<Button
						onClick={() => onLeaderboard("challenge", challenge.id)}
						size="xs"
						variant="ghost"
					>
						<TrophyIcon /> Leaderboard
					</Button>
				</CollapsibleContent>
			</Collapsible>
		</li>
	);
}

/**
 * One campaign (challenge set) with its steps in order, each done, counting or
 * locked, and its bonus rewards. Live sets start on their own: there is
 * nothing to accept or disable.
 */
export function SetPanel({
	set,
	bucket,
	actions,
	words = [],
}: {
	actions: SetActions;
	bucket: Exclude<SetTab, "leaderboard">;
	set: HubSet;
	/** Searched words to mark in the set name. */
	words?: readonly string[];
}) {
	const challenges = stepOrder(set.challenges);
	const locked = bucket === "live" && set.lockedBy.length > 0;
	const bonus = set.bonusAvailable
		? {
				...set.bonusAvailable,
				completed: challenges.filter((c) => c.status === "completed").length,
			}
		: null;
	const showExpiry = bucket !== "completed";
	return (
		<Collapsible
			className={cn(
				"rounded-lg border bg-card",
				locked && "bg-muted/40 text-muted-foreground"
			)}
		>
			<CollapsibleTrigger className="group flex w-full items-start gap-3 p-4 text-left">
				<div className="min-w-0 flex-1 space-y-1">
					<p className="flex items-center gap-2 font-semibold text-sm">
						<Highlight text={set.name} words={words} />
						{set.hasCode ? <Badge variant="outline">Event</Badge> : null}
					</p>
					{set.description ? (
						<p className="text-muted-foreground text-xs">{set.description}</p>
					) : null}
					{locked ? (
						<p className="flex items-center gap-1.5 text-xs">
							<LockIcon aria-hidden="true" className="size-3.5 shrink-0" />
							Opens when you finish {set.lockedBy.join(" and ")}
						</p>
					) : null}
					<div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs">
						{showExpiry ? <ExpiryNote expiresAt={set.expiresAt} /> : null}
						{set.host ? <UserChip prefix="Hosted by" user={set.host} /> : null}
					</div>
					{bucket === "live" && !locked ? (
						<Progress
							aria-label="Campaign progress"
							className="max-w-sm pt-1"
							value={set.progressPercent}
						/>
					) : null}
				</div>
				<ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180" />
			</CollapsibleTrigger>
			<CollapsibleContent className="space-y-3 border-t p-4">
				{challenges.length === 0 ? (
					<p className="text-muted-foreground text-sm">
						This campaign has no contracts yet.
					</p>
				) : (
					<>
						{bonus ? (
							<div className="space-y-2 rounded-md border border-dashed p-3">
								<RewardList rewards={set.rewards} />
								<div className="flex items-center justify-between text-xs">
									<span className="text-muted-foreground">
										Complete <strong>{bonus.label} contracts</strong> to earn
										bonus rewards
									</span>
									<span className="font-mono tabular-nums">
										{bonus.completed}/{bonus.target}
									</span>
								</div>
							</div>
						) : null}
						<ul className="space-y-2">
							{challenges.map((c) => (
								<ChallengeRow
									challenge={c}
									counting={!locked}
									key={c.id}
									onLeaderboard={actions.onLeaderboard}
								/>
							))}
						</ul>
					</>
				)}
			</CollapsibleContent>
		</Collapsible>
	);
}
