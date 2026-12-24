"use client";

import {
	CRASH_START,
	crashMultiplierAt,
	crashText,
} from "@hype/contracts/crash-rules";
import { cn } from "@hype/ui/lib/utils";

import { useSecondsLeft } from "../tables/use-round-clock";
import { CLIMB_HEIGHT, CLIMB_WIDTH, climbPath } from "./crash-state";
import { staysStill } from "./use-crash";

/** Counts down to the takeoff; the first bet of a round starts it. */
function TakeoffClock({
	clockOffset,
	startsAt,
}: {
	clockOffset: number;
	startsAt: string | null;
}) {
	const left = useSecondsLeft(startsAt, clockOffset);
	return left === null
		? "The first bet starts the clock"
		: `Takes off in ${left} s`;
}

/** The line behind the number. */
function ClimbLine({ ms }: { ms: number }) {
	return (
		<svg
			aria-hidden="true"
			className="absolute inset-0 size-full text-brand opacity-60"
			preserveAspectRatio="none"
			viewBox={`0 0 ${CLIMB_WIDTH} ${CLIMB_HEIGHT}`}
		>
			<path
				d={climbPath(ms)}
				fill="none"
				stroke="currentColor"
				strokeLinecap="round"
				strokeWidth="3"
				vectorEffect="non-scaling-stroke"
			/>
		</svg>
	);
}

/** The multiplier while the round runs, else the last crash and the clock. */
export function Climb({
	clockOffset,
	crash,
	flying,
	ms,
	startsAt,
}: {
	clockOffset: number;
	/** Where the last round crashed; null before the first one. */
	crash: number | null;
	flying: boolean;
	ms: number;
	startsAt: string | null;
}) {
	const shown = flying ? crashMultiplierAt(ms) : (crash ?? CRASH_START);
	const crashed = !flying && crash !== null;
	return (
		<div className="relative flex h-44 flex-col items-center justify-center overflow-hidden rounded-xl bg-tint text-center">
			{flying && !staysStill() ? <ClimbLine ms={ms} /> : null}
			{crashed ? (
				<p className="relative text-muted-foreground text-xs">
					The last round crashed at
				</p>
			) : null}
			<p
				aria-hidden={flying}
				className={cn(
					"relative font-semibold text-5xl tabular-nums",
					crashed && "text-destructive"
				)}
			>
				{crashText(shown)}
			</p>
			<p
				className="relative mt-1.5 text-muted-foreground text-xs"
				suppressHydrationWarning
			>
				{flying ? (
					"The round is running"
				) : (
					<TakeoffClock clockOffset={clockOffset} startsAt={startsAt} />
				)}
			</p>
		</div>
	);
}
