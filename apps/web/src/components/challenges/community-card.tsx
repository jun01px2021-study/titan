"use client";

import { plainPlayerName } from "@hype/contracts/colour-codes";
import {
	COMMUNITY_GOAL_REWARD,
	COMMUNITY_TOP_TEXT,
} from "@hype/contracts/community-rewards";
import { ClockIcon, UsersIcon } from "lucide-react";
import { useId } from "react";

import { GoalMeter } from "@/components/community/goal-meter";
import { percentOf } from "@/components/community/logic";
import { TopContributors } from "@/components/community/top-contributors";
import type {
	CommunityContributor,
	CommunityMilestone,
} from "@/components/community/types";
import { useNow } from "@/components/community/use-now";
import { Num } from "@/components/core/num";
import { timeLeft } from "@/components/seasons/season-look";
import { RelativeTime } from "@/components/site/relative-time";
import { profileHref } from "@/components/site/user-chip";
import { smallAvatar } from "@/lib/avatar";

import { partText } from "./community-part";
import { CommunityTiers } from "./community-tiers";
import type { CommunityOverview, CommunityPart } from "./types";

type Week = NonNullable<CommunityOverview["current"]>;

/** What everyone who helped gets at 100%; more by place: CommunityTiers. */
function chestMilestone(week: Week): CommunityMilestone {
	return {
		kind: "crate",
		paidToYou: false,
		percent: 100,
		reached: week.status === "completed",
		reward: `${COMMUNITY_GOAL_REWARD} for everyone who helped`,
	};
}

function topOf(week: Week): CommunityContributor[] {
	return week.topContributors.map((t, i) => {
		// Widened to string first: `Route ?? undefined` is too big a union for TypeScript.
		const href: string | null = profileHref(t.user?.steamId);
		return {
			amount: t.points,
			avatarUrl: smallAvatar(t.user?.avatar),
			href: href ?? undefined,
			// Steam names can carry chat colour tags ("<#ef8141>Name"): show the name only.
			name: plainPlayerName(t.user?.name) || "Unknown player",
			rank: i + 1,
		};
	});
}

function WeekPill({ week }: { week: Week }) {
	const now = useNow();
	if (week.status === "completed") {
		return (
			<p className="cg-pill" suppressHydrationWarning>
				<RelativeTime
					date={week.completedAt ?? week.expiresAt}
					prefix="Reached"
				/>
			</p>
		);
	}
	const left = timeLeft(week.expiresAt, now);
	return (
		<p className="cg-pill" suppressHydrationWarning>
			<ClockIcon aria-hidden="true" className="size-4" />
			{left ? `Resets in ${left}` : "Week over"}
		</p>
	);
}

/** "Your part": the viewer's points this week, their place and a stamp. */
function YourPart({
	byPlace,
	done,
	you,
}: {
	byPlace: boolean;
	done: boolean;
	you: CommunityPart | null;
}) {
	if (!you) {
		return (
			<section className="cg-you" data-state="out">
				<h3 className="font-bold text-base">Your part</h3>
				<p className="mt-2 text-muted-foreground text-sm">
					Sign in to see your points this week.
				</p>
			</section>
		);
	}
	const helped = you.points > 0;
	return (
		<section className="cg-you" data-state={helped ? "in" : "short"}>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<h3 className="font-bold text-base">Your part</h3>
					<p className="cg-you-amount">
						<Num value={you.points} />
						<span className="cg-you-unit"> points</span>
					</p>
					{you.rank ? (
						<p className="mt-1 text-muted-foreground text-sm tabular-nums">
							#<Num value={you.rank} /> this week
						</p>
					) : null}
				</div>
				{helped || !done ? (
					<span className="cg-stamp" data-state={helped ? "in" : "short"}>
						{helped ? "Helped" : "Not yet"}
					</span>
				) : null}
			</div>
			<p className="mt-2 font-medium text-sm">
				{partText(you, { byPlace, done })}
			</p>
		</section>
	);
}

/** Earlier weeks, newest first. */
function PastWeeks({ data }: { data: CommunityOverview }) {
	const past = data.recent.filter((w) => w.id !== data.current?.id).slice(0, 8);
	if (past.length === 0) {
		return null;
	}
	return (
		<section className="mt-5">
			<h3 className="font-bold text-base">Past weeks</h3>
			<ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
				{past.map((w) => (
					<li
						className="min-w-0 rounded-xl bg-foreground/4 px-3 py-2 text-xs"
						key={w.id}
					>
						<p className="text-muted-foreground">Week {w.week}</p>
						<p className="truncate font-semibold">{w.challengeName}</p>
						<p className="text-muted-foreground tabular-nums">
							{w.status === "completed"
								? "Goal reached"
								: `${Math.floor(w.percent)}%`}
						</p>
					</li>
				))}
			</ol>
		</section>
	);
}

/**
 * The weekly community goal: the challenge, the big meter with the Legendary
 * chest at 100%, the countdown, how many players helped and the top 10, what
 * each place earns (#1406), then the weeks before it. Styles: `.cg-weekly` in community.css.
 */
export function CommunityCard({ data }: { data: CommunityOverview }) {
	const week = data.current;
	const titleId = useId();
	if (!week) {
		return (
			<section
				aria-labelledby={titleId}
				className="cg-weekly"
				data-tone="titan"
			>
				<p className="cg-kicker">Community goal</p>
				<h2 className="cg-title mt-1.5" id={titleId}>
					No community goal this week
				</h2>
				<PastWeeks data={data} />
			</section>
		);
	}
	const done = week.status === "completed";
	const byPlace = week.rewardsByPlace === true;
	return (
		<section aria-labelledby={titleId} className="cg-weekly" data-tone="titan">
			<header className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0 space-y-1.5">
					<p className="cg-kicker">
						<span className="cg-kicker-chip">Week {week.week}</span>
						Community goal
					</p>
					<h2 className="cg-title" id={titleId}>
						{week.challengeName}
					</h2>
					<p className="font-medium text-muted-foreground">
						{done
							? "Goal reached. Everyone who helped got a Legendary chest."
							: "Play on our servers to add to it. Everyone who helps gets a Legendary chest when it reaches 100%."}
						{byPlace ? ` ${COMMUNITY_TOP_TEXT}` : null}
					</p>
				</div>
				<WeekPill week={week} />
			</header>

			<GoalMeter
				caption={
					<p className="cg-total">
						<b>
							<Num value={week.progress} />
						</b>
						<span className="text-muted-foreground">
							{" "}
							/ <Num value={week.goal} />
						</span>
					</p>
				}
				className="mt-6"
				label={`${week.challengeName}: community progress`}
				milestones={[chestMilestone(week)]}
				percent={percentOf(week.progress, week.goal)}
			/>

			<p className="mt-4 inline-flex items-center gap-2 font-semibold text-sm">
				<UsersIcon
					aria-hidden="true"
					className="size-4 text-muted-foreground"
				/>
				<Num value={week.participants} />{" "}
				{week.participants === 1 ? "player helped" : "players helped"}
			</p>

			<div className="mt-5 grid gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
				<YourPart byPlace={byPlace} done={done} you={data.you ?? null} />
				<TopContributors note="" top={topOf(week)} unit="points" />
			</div>

			<CommunityTiers byPlace={byPlace} rank={data.you?.rank ?? null} />

			<PastWeeks data={data} />
		</section>
	);
}
