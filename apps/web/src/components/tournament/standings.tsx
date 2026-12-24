import type {
	TournamentRound,
	TournamentStanding,
} from "@hype/contracts/tournaments-schemas";
import { cn } from "@hype/ui/lib/utils";

import { EntryAuthor } from "@/components/contests/entry-author";
import { ViewerDate } from "@/components/core/viewer-date";
import { formatNumber, formatNumberFull } from "@/lib/format";

/** Players of a tournament in order (#108): live leaders or final places. */
export function Standings({
	label,
	rounds,
	showRound = false,
	standings,
}: {
	label: string;
	rounds: readonly TournamentRound[];
	/** Say in which round each player went out. */
	showRound?: boolean;
	standings: readonly TournamentStanding[];
}) {
	return (
		<ol aria-label={label} className="grid gap-1">
			{standings.map(
				({ completedAt, mine, place, player, progress, round }) => (
					<li
						className={cn(
							"flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl p-3",
							mine ? "bg-tint-strong" : "bg-card"
						)}
						key={place}
					>
						<span className="w-12 shrink-0 font-medium text-sm tabular-nums">
							#{formatNumberFull(place)}
						</span>
						<div className="min-w-0 flex-1">
							<EntryAuthor author={player} />
						</div>
						<span className="text-muted-foreground text-sm">
							{showRound && rounds[round] ? `${rounds[round].name}, ` : ""}
							{completedAt ? (
								<>
									done <ViewerDate at={completedAt} format="time" />
								</>
							) : (
								`${formatNumber(progress)} of ${formatNumber(rounds[round]?.goal ?? 0)}`
							)}
						</span>
					</li>
				)
			)}
		</ol>
	);
}
