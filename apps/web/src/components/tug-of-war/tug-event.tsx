"use client";

import type { TugEventView, TugState } from "@hype/contracts/tug-of-war";
import {
	TUG_ACTIVE_XP,
	TUG_SIDE_NAMES,
	TUG_SIDES,
} from "@hype/contracts/tug-of-war-rules";
import { buttonVariants } from "@hype/ui/components/button";
import Link from "next/link";

import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { Countdown } from "@/components/xmas/shared/countdown";
import { useHydrated } from "@/hooks/use-hydrated";
import { countLabel, formatNumberFull } from "@/lib/format";
import { formatUtcDateTime, formatViewerDateTime } from "@/lib/utc";

import { TugRope } from "./tug-rope";
import { TugSideCard } from "./tug-side-card";
import { usePickSide } from "./use-tug";

function Clock({ event, onDone }: { event: TugEventView; onDone: () => void }) {
	const format = useHydrated() ? formatViewerDateTime : formatUtcDateTime;
	if (event.phase === "ended") {
		return <p>Ended {format(event.endedAt)}.</p>;
	}
	if (event.phase === "counting") {
		return (
			<p>
				The time is up. The last XP is being added, the result is here in about
				two minutes.
			</p>
		);
	}
	return (
		<>
			<p>
				Ends in{" "}
				<Countdown
					className="font-semibold text-foreground tabular-nums"
					onDone={onDone}
					to={event.endsAt}
				/>
				, on {format(event.endsAt)}.
			</p>
			<p>XP earned until {format(event.countedTo)} is in the score.</p>
		</>
	);
}

/** What the viewer has done, or has to do to take part. */
function You({
	event,
	viewer,
}: {
	event: TugEventView;
	viewer: TugState["viewer"];
}) {
	if (!viewer) {
		return event.phase === "live" ? (
			<div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-card p-5">
				<p className="font-semibold">Sign in to pick your side.</p>
				<SteamSignInButton callbackURL="/black-vs-white" size="default" />
			</div>
		) : null;
	}
	if (!viewer.side) {
		return event.phase === "live" ? (
			<p className="rounded-3xl bg-card p-5 font-semibold">
				Pick your side. You pick once, and it stays until the event is over.
			</p>
		) : null;
	}
	const missing = TUG_ACTIVE_XP - viewer.xp;
	return (
		<div className="space-y-3 rounded-3xl bg-card p-5">
			<p className="font-semibold tabular-nums">
				You play for {TUG_SIDE_NAMES[viewer.side]} and earned{" "}
				{formatNumberFull(viewer.xp)} XP for it.
			</p>
			{missing > 0 && event.phase === "live" ? (
				<p className="text-muted-foreground text-sm">
					Earn {formatNumberFull(missing)} more XP on any Titan server and you
					count for your side and its reward.
				</p>
			) : null}
			{viewer.rewarded ? (
				<Link className={buttonVariants()} href="/contracts/campaign">
					Open your reward contract
				</Link>
			) : null}
		</div>
	);
}

function Reward({ event }: { event: TugEventView }) {
	const { reward } = event;
	if (!reward) {
		return null;
	}
	return (
		<section className="space-y-2 rounded-3xl bg-card p-5">
			<h2 className="font-semibold text-lg">For the winning side</h2>
			<p className="text-pretty text-muted-foreground text-sm">
				The campaign contract <b className="text-foreground">{reward.name}</b>,
				open for {countLabel(reward.days, "day")} after the event. Every player
				of the side with at least {TUG_ACTIVE_XP} XP in the event gets it.
			</p>
			{reward.contracts.length > 0 ? (
				<ul className="list-disc space-y-1 pl-5 text-sm">
					{reward.contracts.map((name) => (
						<li key={name}>{name}</li>
					))}
				</ul>
			) : null}
		</section>
	);
}

function Rules({ event }: { event: TugEventView }) {
	return (
		<section className="space-y-2 rounded-3xl bg-card p-5">
			<h2 className="font-semibold text-lg">How it works</h2>
			<ul className="list-disc space-y-1 pl-5 text-muted-foreground text-sm">
				<li>XP you earn by playing on any Titan server pulls the rope.</li>
				<li>
					The score is XP per active player, so the bigger side does not win by
					size. You are active from {TUG_ACTIVE_XP} XP in the event.
				</li>
				<li>
					A side that leads by {formatNumberFull(event.pullXp)} XP a player wins
					at once. If nobody does, the side in front at the end wins.
				</li>
				<li>EXP packs and the casino do not count.</li>
			</ul>
		</section>
	);
}

/** The event on now, or the last one while its reward runs. */
export function TugEvent({
	event,
	onTimeUp,
	viewer,
}: {
	event: TugEventView;
	onTimeUp: () => void;
	viewer: TugState["viewer"];
}) {
	const pick = usePickSide();
	const canPick = event.phase === "live" && viewer !== null && !viewer.side;
	return (
		<div className="space-y-4">
			<section className="space-y-5 rounded-3xl bg-card p-5 sm:p-8">
				<h2 className="text-balance text-center font-semibold text-lg">
					{event.name}
				</h2>
				<TugRope event={event} />
				<div className="space-y-1 text-pretty text-center text-muted-foreground text-sm">
					<Clock event={event} onDone={onTimeUp} />
				</div>
			</section>
			<div className="grid grid-cols-2 gap-3 sm:gap-4">
				{TUG_SIDES.map((side) => (
					<TugSideCard
						busy={pick.isPending}
						isMine={viewer?.side === side}
						key={side}
						onPick={
							canPick ? () => pick.mutate({ eventId: event.id, side }) : null
						}
						side={side}
						team={event.teams[side]}
					/>
				))}
			</div>
			<You event={event} viewer={viewer} />
			<div className="grid gap-4 md:grid-cols-2">
				<Reward event={event} />
				<Rules event={event} />
			</div>
		</div>
	);
}
