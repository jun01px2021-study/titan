import type { WinRunView } from "@hype/contracts/win-run-api";
import { prizeText } from "@hype/contracts/win-run-text";

import { RelativeTime } from "@/components/site/relative-time";
import { SIDE_TITLE } from "@/components/site/section-title";
import { countLabel } from "@/lib/format";

/** The last runs that are over, and what each one paid. */
export function LastRuns({ runs }: { runs: readonly WinRunView[] }) {
	return (
		<section
			aria-labelledby="last-runs-heading"
			className="space-y-3 rounded-xl bg-card p-5 sm:p-6"
		>
			<h2 className={SIDE_TITLE} id="last-runs-heading">
				Your last runs
			</h2>
			<ul className="divide-y divide-border/60 text-sm">
				{runs.map(({ endedAt, id, losses, paid, startedAt, wins }) => (
					<li
						className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5"
						key={id}
					>
						<span className="font-medium">
							{countLabel(wins, "win")}, {countLabel(losses, "loss", "losses")}
						</span>
						<RelativeTime
							className="text-muted-foreground text-xs"
							date={endedAt ?? startedAt}
							past
							withTitle
						/>
						<span className="w-full text-muted-foreground tabular-nums">
							{paid ? prizeText(paid) : "No reward"}
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}
