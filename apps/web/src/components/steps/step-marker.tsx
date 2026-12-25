import { cn } from "@hype/ui/lib/utils";
import { CheckIcon, LockIcon } from "lucide-react";

import type { StepState } from "./step-model";

/** The ring of the current step: r 12 in a 28 box, a 3 px stroke. */
const R = 12;
const ROUND = 2 * Math.PI * R;

/**
 * The mark of one step on the timeline: a big filled check once done, a ring
 * that fills with the progress for the step counting now, a hollow circle
 * for the steps after it and a lock for a step that is not open yet. The
 * number sits inside the ring and the hollow circle. Decorative: the row
 * says the same in words.
 */
export function StepMarker({
	state,
	n,
	progress,
	goal,
	className,
}: {
	state: StepState;
	n: number;
	progress: number;
	goal: number;
	className?: string;
}) {
	const share = goal > 0 ? Math.min(1, Math.max(0, progress / goal)) : 0;
	return (
		<span
			aria-hidden="true"
			className={cn(
				"relative inline-flex size-7 shrink-0 items-center justify-center rounded-full font-semibold text-xs tabular-nums",
				state === "done" && "bg-success text-background",
				state === "current" && "text-foreground",
				state === "next" && "bg-background text-muted-foreground",
				state === "locked" && "bg-tint-strong text-muted-foreground",
				className
			)}
		>
			{state === "done" ? (
				<CheckIcon className="size-4.5" strokeWidth={3} />
			) : null}
			{state === "locked" ? <LockIcon className="size-3.5" /> : null}
			{state === "next" ? (
				<>
					<span className="absolute inset-0 rounded-full ring-2 ring-muted-foreground/40 ring-inset" />
					{n}
				</>
			) : null}
			{state === "current" ? (
				<>
					<svg
						aria-hidden="true"
						className="absolute inset-0 size-7 -rotate-90"
						focusable="false"
						viewBox="0 0 28 28"
					>
						<circle
							className="stroke-tint-strong"
							cx="14"
							cy="14"
							fill="none"
							r={R}
							strokeWidth="3"
						/>
						<circle
							className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
							cx="14"
							cy="14"
							fill="none"
							r={R}
							stroke="var(--step)"
							strokeDasharray={ROUND}
							strokeDashoffset={ROUND * (1 - share)}
							strokeLinecap={share > 0 ? "round" : "butt"}
							strokeWidth="3"
						/>
					</svg>
					<span className="relative">{n}</span>
				</>
			) : null}
		</span>
	);
}

/**
 * The line from one step down to the next: solid green out of a finished
 * step, dashed toward the steps still to come.
 */
export function StepLink({ solid }: { solid: boolean }) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"mx-auto block w-0.5 flex-1 rounded-full",
				solid ? "bg-success" : "text-muted-foreground/45"
			)}
			style={
				solid
					? undefined
					: {
							backgroundImage:
								"repeating-linear-gradient(to bottom, currentColor 0 4px, transparent 4px 8px)",
						}
			}
		/>
	);
}
