import { type AuctionPhase, closingShare } from "@hype/contracts/auction-rules";
import { cn } from "@hype/ui/lib/utils";
import { TimerIcon } from "lucide-react";
import type { CSSProperties } from "react";

import { ViewerDate } from "@/components/core/viewer-date";
import { clockText, startsInWords, timeLeftWords } from "./auction-clock";
import "@/auctions.css";

/** "Ended Dec 3, 2026, 8:14 PM SGT" in the viewer's time zone. */
export function EndTime({
	endsAt,
	prefix,
	className,
}: {
	endsAt: string;
	prefix: string;
	className?: string;
}) {
	return (
		<span className={className}>
			{prefix} <ViewerDate at={endsAt} format="time" />
		</span>
	);
}

const CLOCK_LABEL: Record<AuctionPhase, string> = {
	closing: "Time left",
	ended: "Auction",
	open: "Time left",
	upcoming: "Starts in",
};

/**
 * The big clock of the auction page: to the end, or to the start of a Titan
 * auction that has not started. Screen readers get the time in words and are
 * not told every second: `role="timer"` is silent by default.
 */
export function Countdown({
	left,
	phase,
	endsAt,
	startsAt,
}: {
	/** Milliseconds left: to the start while it is upcoming, then to the end. */
	left: number;
	phase: AuctionPhase;
	endsAt: string;
	startsAt: string;
}) {
	const upcoming = phase === "upcoming";
	return (
		<div>
			<p className="text-muted-foreground text-xs">{CLOCK_LABEL[phase]}</p>
			<p
				aria-label={upcoming ? startsInWords(left) : timeLeftWords(left)}
				className={cn(
					"font-display font-extrabold text-4xl tabular-nums leading-none sm:text-5xl",
					phase === "closing" && "text-warning",
					phase === "ended" && "text-muted-foreground"
				)}
				role="timer"
			>
				{phase === "ended" ? "Ended" : clockText(left)}
			</p>
			{upcoming ? (
				<EndTime
					className="mt-1.5 block text-muted-foreground text-xs"
					endsAt={startsAt}
					prefix="Starts"
				/>
			) : null}
			<EndTime
				className="mt-1.5 block text-muted-foreground text-xs"
				endsAt={endsAt}
				prefix={phase === "ended" ? "On" : "Ends"}
			/>
		</div>
	);
}

/**
 * The last 5 minutes, across the foot of the hero: what a bid does to the
 * clock now, and a bar that drains with it. A late bid fills the bar again.
 */
export function ClosingStrip({
	left,
	extensions,
}: {
	left: number;
	/** Times a late bid has moved the end so far. */
	extensions: number;
}) {
	return (
		<div className="relative bg-warning/10 px-4 py-2.5 sm:px-6">
			<p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
				<TimerIcon aria-hidden="true" className="size-4 text-warning" />
				<span className="font-semibold">Final 5 minutes.</span>
				<span className="text-muted-foreground">
					Every new bid sets the clock back to 5:00.
				</span>
				{extensions > 0 ? (
					<span className="text-muted-foreground sm:ml-auto">
						Extended {extensions} {extensions === 1 ? "time" : "times"} so far
					</span>
				) : null}
			</p>
			<span
				aria-hidden="true"
				className="auction-fuse absolute inset-x-0 bottom-0 z-10 h-1 bg-warning"
				style={{ "--share": closingShare(left) } as CSSProperties}
			/>
		</div>
	);
}
