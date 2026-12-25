"use client";

import { WIN_RUN, WIN_RUN_TOP } from "@hype/contracts/win-run";
import type { WinRunSummary } from "@hype/contracts/win-run-api";
import { Button } from "@hype/ui/components/button";

import { SIDE_TITLE } from "@/components/site/section-title";
import { countLabel, formatDayUtc } from "@/lib/format";

import { useStartWinRun } from "./use-win-run";

/** No run going: what one is, and the button that starts it. */
export function StartCard({ week }: { week: WinRunSummary["week"] }) {
	const start = useStartWinRun();
	return (
		<section
			aria-labelledby="start-heading"
			className="space-y-4 rounded-xl bg-card p-5 sm:p-6"
		>
			<h2 className={SIDE_TITLE} id="start-heading">
				Start a run
			</h2>
			<p className="text-sm">
				A run ends after {countLabel(WIN_RUN.lossLimit, "loss", "losses")} or{" "}
				{countLabel(WIN_RUN_TOP, "win")}, or when you end it. Then you get the
				reward for your wins, once.
			</p>
			<Button
				busy={start.isPending}
				className="w-full sm:w-auto"
				disabled={week.left === 0}
				onClick={() => start.mutate()}
			>
				Start a run
			</Button>
			<p className="text-muted-foreground text-sm">
				{week.left > 0
					? `It is free. ${countLabel(week.left, "run")} left this week.`
					: `No runs left this week. New ones on ${formatDayUtc(week.resetsAt)}, 00:00 UTC.`}
			</p>
		</section>
	);
}
