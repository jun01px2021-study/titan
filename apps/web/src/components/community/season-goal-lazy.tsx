"use client";

import dynamic from "next/dynamic";

/** The season goal as a chunk of its own: most seasons' first days have none. */
export const SeasonGoalLazy = dynamic(() =>
	import("./season-goal").then((m) => m.SeasonGoal)
);
