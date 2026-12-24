"use client";

/**
 * Stars earned besides building, as the player sees them: the daily goal on
 * the machine, and the "+1 star" on the card of an attack or a finished map.
 * Display only: every number comes from the server's answers.
 */
import "./fortune-goal.css";

import type { FortuneState } from "@hype/contracts/fortune";

import { clock, cssVars, useBumps } from "./fortune-hooks";
import { ffCount } from "./fortune-number";

export type FortuneGoalView = FortuneState["goal"] & {
	/** Until the next goal starts, at midnight UTC. */
	nextInSeconds: number;
};

/** "+1 star" beside a star, on a cream card. */
export function StarGain({ stars }: { stars: number }) {
	return (
		<span className="ff-star-gain font-display font-extrabold tabular-nums">
			+{ffCount(stars, "star")}
		</span>
	);
}

/** Today's goal: how far it is, what it gives, and that it is done. */
export function DailyGoal({ goal }: { goal: FortuneGoalView }) {
	const { done, nextInSeconds, spins, stars, target } = goal;
	const reached = useBumps(done, (before, now) => now && !before);
	const gives = `+${ffCount(stars, "star")}`;
	return (
		<div className="ff-goal" data-done={done ? "" : undefined}>
			<p>
				<span>
					{done ? "Daily goal done" : `Daily goal: ${spins} of ${target} spins`}
				</span>
				<span className="ff-goal-gives font-display font-extrabold">
					{gives}
				</span>
			</p>
			{done ? (
				<p className="ff-soft tabular-nums">
					Next goal in {clock(nextInSeconds)}
				</p>
			) : (
				<span
					aria-hidden="true"
					className="ff-tube"
					style={cssVars({ "--level": spins / target })}
				>
					<span />
				</span>
			)}
			{reached > 0 ? (
				<span
					aria-hidden="true"
					className="ff-float ff-float-coins font-display font-extrabold"
					key={reached}
				>
					{gives}
				</span>
			) : null}
		</div>
	);
}
