import type { MapDetail } from "@hype/contracts/maps";
import { cn } from "@hype/ui/lib/utils";
import { Num } from "@/components/core/num";
import { countLabel, formatNumber } from "@/lib/format";
import { formatHours } from "../shared/format";
import { formatDuration, winShares } from "./format";
import { Figure, Panel, PanelEmpty } from "./panel";
import { TEAM_FILL, TEAM_TEXT } from "./team";
import { hasPlayStats } from "./view-model";

const HALF = "sm:col-span-3 lg:col-span-1";
const THIRD = "sm:col-span-2 lg:col-span-1";

/**
 * Hours, players, rounds, mean round and who wins: the map in numbers. Rounds
 * are recorded on player against player maps only, and not on every old map:
 * without any, the most players at once stands there instead of "0 rounds".
 */
export function MapNumbers({
	detail,
}: {
	detail: Pick<MapDetail, "allTime" | "last30Full">;
}) {
	const { allTime, last30Full } = detail;
	const hasRounds = allTime.rounds > 0;
	const half = hasRounds ? HALF : "";
	return (
		<Panel id="map-numbers" title="Numbers">
			{hasPlayStats(detail) ? (
				<div className="space-y-5">
					{/* With rounds: phone 2 + 2 + 1 wide, tablet 2 + 3, desktop one row of 5. Without: 2 + 2, desktop one row of 4. No empty cells. */}
					<dl
						className={cn(
							"grid grid-cols-2 gap-2",
							hasRounds ? "sm:grid-cols-6 lg:grid-cols-5" : "lg:grid-cols-4"
						)}
					>
						<Figure
							className={half}
							label="Hours played"
							value={formatHours(allTime.secondsPlayed)}
						/>
						<Figure
							className={half}
							label="Hours, last 30 days"
							value={formatHours(last30Full.secondsPlayed)}
						/>
						<Figure
							className={hasRounds ? THIRD : ""}
							detail={`${formatNumber(last30Full.uniquePlayers)} in 30 days`}
							label="Players"
							value={<Num value={allTime.uniquePlayers} />}
						/>
						{hasRounds ? (
							<>
								<Figure
									className={THIRD}
									detail={`${formatNumber(last30Full.rounds)} in 30 days`}
									label="Rounds"
									value={<Num value={allTime.rounds} />}
								/>
								<Figure
									className={cn("col-span-2", THIRD)}
									label="Mean round"
									value={formatDuration(allTime.roundSecondsAvg)}
								/>
							</>
						) : (
							<Figure
								detail={`${formatNumber(last30Full.peakPlayers)} in 30 days`}
								label="Most players at once"
								value={<Num value={allTime.peakPlayers} />}
							/>
						)}
					</dl>
					<WinBar wins={allTime.wins} />
				</div>
			) : (
				<PanelEmpty>No rounds recorded on this map yet.</PanelEmpty>
			)}
		</Panel>
	);
}

/** RED wins, stalemates and BLU wins as one bar, with the numbers in words. */
export function WinBar({ wins }: { wins: MapDetail["allTime"]["wins"] }) {
	const share = winShares(wins);
	if (share.total === 0) {
		return null;
	}
	const summary = `Of ${countLabel(share.total, "round")}, RED won ${share.red}%, BLU won ${share.blu}%, ${share.stalemate}% ended in a stalemate.`;
	return (
		<div>
			<div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
				<span className={cn("font-semibold", TEAM_TEXT.red)}>
					RED {share.red}%
				</span>
				{share.stalemate > 0 ? (
					<span className="text-muted-foreground text-xs">
						Stalemate {share.stalemate}%
					</span>
				) : null}
				<span className={cn("font-semibold", TEAM_TEXT.blu)}>
					BLU {share.blu}%
				</span>
			</div>
			<div
				aria-label={summary}
				className="flex h-3 overflow-hidden rounded-full bg-muted"
				role="img"
			>
				<span style={{ backgroundColor: TEAM_FILL.red, flexGrow: share.red }} />
				{share.stalemate > 0 ? (
					<span
						className="bg-muted-foreground/45"
						style={{ flexGrow: share.stalemate }}
					/>
				) : null}
				<span style={{ backgroundColor: TEAM_FILL.blu, flexGrow: share.blu }} />
			</div>
		</div>
	);
}
