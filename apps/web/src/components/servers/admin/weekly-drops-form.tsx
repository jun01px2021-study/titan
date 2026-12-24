"use client";

import {
	WEEKLY_DROPS_HINT,
	WEEKLY_DROPS_HOURS,
	weeklyDropsNumber,
} from "@hype/contracts/weekly-drops";

import { ConfigNumberForm } from "./config-number-form";

/** The item drops a player who plays gets for sure each week (#157). */
export function WeeklyDropsForm({
	goal,
	queryKey,
}: {
	goal: number;
	queryKey: readonly string[];
}) {
	return (
		<ConfigNumberForm
			about={`A player gets at least this many item drops a week, spread over ${WEEKLY_DROPS_HOURS} hours of active play. A player who is behind gets one when their next 20-minute roll gives nothing. Hourly limits and server budgets come first.`}
			hint={WEEKLY_DROPS_HINT}
			label="Item drops a week"
			note="0 turns it off: then only the normal chances count."
			parse={weeklyDropsNumber}
			queryKey={queryKey}
			setting="weeklyDrops"
			title="Weekly drops"
			value={goal}
		/>
	);
}
