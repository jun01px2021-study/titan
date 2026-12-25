import { mapName } from "@hype/contracts/law-notes";
import type { WinRunGame } from "@hype/contracts/win-run";
import type { WinRunView } from "@hype/contracts/win-run-api";
import { cn } from "@hype/ui/lib/utils";

import { RelativeTime } from "@/components/site/relative-time";

const KIND: Record<WinRunGame, string> = {
	mission: "MvM mission",
	round: "Round",
};

/** The games of a run that counted, newest first. */
export function RunGames({ games }: { games: WinRunView["games"] }) {
	return (
		<ul className="divide-y divide-border/60 text-sm">
			{games.toReversed().map(({ at, kind, map, won }) => (
				<li
					className="flex items-baseline justify-between gap-3 py-2"
					key={`${at}-${kind}-${map}`}
				>
					<span className="min-w-0">
						<span
							className={cn(
								"font-medium",
								won ? "text-success" : "text-destructive"
							)}
						>
							{won ? "Won" : "Lost"}
						</span>{" "}
						{KIND[kind]} on {mapName(map)}
					</span>
					<RelativeTime
						className="shrink-0 text-muted-foreground text-xs"
						date={at}
						past
						withTitle
					/>
				</li>
			))}
		</ul>
	);
}
