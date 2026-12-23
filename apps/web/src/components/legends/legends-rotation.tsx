"use client";

// The rotation of the community fight (#871) on the boss page, the home boss
// card and the contracts card: the legend whose turn runs now, a countdown to
// the next and today's order. Everything comes from the clock and the legends
// still standing (@hype/contracts/legends-rotation), the same as the API and
// the game servers; at the end of a turn the page reads again so its stage
// moves on.
import {
	type Legend,
	type RotationTurn,
	rotationNextTurn,
	rotationSchedule,
	rotationTurnAt,
} from "@hype/contracts/legends-hunt";
import { cn } from "@hype/ui/lib/utils";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";

import { zonedFormat } from "@/lib/zone";

import { timeLeftText } from "./legends-fight-text";

type RotationLegend = Pick<
	Legend,
	"beatenAt" | "name" | "numeral" | "slot" | "status"
>;

const tick = (onChange: () => void) => {
	const id = setInterval(onChange, 1000);
	return () => clearInterval(id);
};
/** Whole seconds, so every read within a second agrees. */
const clientNow = () => Math.floor(Date.now() / 1000) * 1000;
/** No clock on the server: the times are the viewer's own. */
const serverNow = () => null;

/** The viewer's clock, ticking each second; null before hydration. */
function useClock(): number | null {
	return useSyncExternalStore(tick, clientNow, serverNow);
}

/** "10:17", in the viewer's own zone (lib/zone.ts). */
const CLOCK = zonedFormat(undefined, {
	hour: "numeric",
	minute: "2-digit",
});

/**
 * Reads the page again once the running turn is over, so its stage moves on.
 * Rendered only after hydration (the router is not there in a plain render).
 */
function TurnRefresh({ ends, now }: { ends: number; now: number }) {
	const router = useRouter();
	const done = useRef<number | null>(null);
	useEffect(() => {
		if (now < ends || done.current === ends) {
			return;
		}
		done.current = ends;
		router.refresh();
	}, [ends, now, router]);
	return null;
}

function nameOf(legends: readonly RotationLegend[], slot: number) {
	return legends.find((l) => l.slot === slot);
}

/** "IV Name" for a slot, the numeral alone when the legend is not known. */
function label(legends: readonly RotationLegend[], slot: number, numeral = "") {
	const legend = nameOf(legends, slot);
	return legend ? `${legend.numeral} ${legend.name}` : numeral;
}

function stateOf(
	legend: RotationLegend | undefined,
	turn: RotationTurn,
	now: number
): string | null {
	if (legend?.status === "beaten") {
		return "Defeated";
	}
	if (legend?.status === "escaped") {
		return "Got away";
	}
	if (now >= turn.startsAt.getTime() && now < turn.endsAt.getTime()) {
		return "Now";
	}
	return now >= turn.endsAt.getTime() ? "Done" : null;
}

/** "Target now: IV Name" and "V Name takes over in 1 h 12 min". */
function Lines({
	current,
	legends,
	next,
	now,
}: {
	current: RotationTurn;
	legends: readonly RotationLegend[];
	next: RotationTurn;
	now: number;
}) {
	const left = timeLeftText(next.startsAt.getTime(), now) ?? "under a minute";
	const nextChange =
		next.slot === current.slot
			? "Its next turn starts"
			: `${label(legends, next.slot)} takes over`;
	return (
		<>
			<p className="font-semibold">
				Target now: {label(legends, current.slot)}
			</p>
			<p className="text-muted-foreground">
				{nextChange} in{" "}
				<time dateTime={next.startsAt.toISOString()}>{left}</time>
			</p>
		</>
	);
}

/**
 * The rotation in full (boss page, contracts card): the target, the
 * countdown, then today's turns with their times in the viewer's zone and who
 * is defeated. Compact (home card): the two lines and the numerals of the
 * legends still standing in today's order.
 */
export function LegendsRotation({
	className,
	compact = false,
	legends,
}: {
	className?: string;
	compact?: boolean;
	legends: readonly RotationLegend[];
}) {
	const now = useClock();
	if (now === null || legends.length === 0) {
		return null;
	}
	const current = rotationTurnAt(new Date(now), legends);
	const refresh = <TurnRefresh ends={current.endsAt.getTime()} now={now} />;
	const next = rotationNextTurn(current, legends);
	const today = rotationSchedule(new Date(now), legends);
	const defeated = legends.filter(
		(l) => l.status === "beaten" && !today.some((turn) => turn.slot === l.slot)
	);
	const order = current.reversed ? "VII to I" : "I to VII";
	const tomorrow = current.reversed ? "I to VII" : "VII to I";
	if (compact) {
		return (
			<div className={cn("text-xs", className)}>
				{refresh}
				<Lines current={current} legends={legends} next={next} now={now} />
				<ol aria-label={`Today's order, ${order}`} className="mt-2 flex gap-1">
					{today.map((turn) => {
						const legend = nameOf(legends, turn.slot);
						const live = turn.turn === current.turn;
						return (
							<li
								aria-current={live ? "true" : undefined}
								className={cn(
									"flex h-6 min-w-0 flex-1 items-center justify-center rounded-full bg-foreground/[0.06] font-semibold text-[10px]",
									live && "bg-brand text-brand-foreground",
									legend?.status === "beaten" && "line-through opacity-60"
								)}
								key={turn.turn}
								title={legend ? `${legend.numeral} ${legend.name}` : undefined}
							>
								{legend?.numeral ?? turn.slot}
							</li>
						);
					})}
				</ol>
			</div>
		);
	}
	return (
		<section
			aria-label="Today's rotation"
			className={cn("rounded-2xl bg-muted/60 p-4 text-sm", className)}
		>
			{refresh}
			<Lines current={current} legends={legends} next={next} now={now} />
			<ol className="mt-3 grid gap-1">
				{today.map((turn) => {
					const legend = nameOf(legends, turn.slot);
					const state = stateOf(legend, turn, now);
					const live = turn.turn === current.turn;
					return (
						<li
							aria-current={live ? "true" : undefined}
							className={cn(
								"flex items-center gap-3 rounded-lg px-2 py-1.5",
								live && "bg-brand/15 font-semibold",
								state === "Done" && "text-muted-foreground"
							)}
							key={turn.turn}
						>
							<span className="w-28 shrink-0 text-muted-foreground tabular-nums">
								<time dateTime={turn.startsAt.toISOString()}>
									{CLOCK.format(turn.startsAt)}
								</time>
								{" – "}
								<time dateTime={turn.endsAt.toISOString()}>
									{CLOCK.format(turn.endsAt)}
								</time>
							</span>
							<span
								className={cn(
									"min-w-0 flex-1 truncate",
									legend?.status === "beaten" && "line-through"
								)}
							>
								{label(legends, turn.slot, `Legend ${turn.slot}`)}
							</span>
							{state ? (
								<span className="shrink-0 text-muted-foreground text-xs">
									{state}
								</span>
							) : null}
						</li>
					);
				})}
			</ol>
			{defeated.length > 0 ? (
				<p className="mt-2 text-muted-foreground text-xs">
					Defeated: {defeated.map((l) => `${l.numeral} ${l.name}`).join(", ")}
				</p>
			) : null}
			<p className="mt-2 text-muted-foreground text-xs">
				Today runs {order}, tomorrow {tomorrow}. The legends still standing
				share the day equally from 00:00 UTC. When one falls, the next takes
				over at once. Each keeps its health between turns.
			</p>
		</section>
	);
}
