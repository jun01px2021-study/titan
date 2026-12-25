"use client";

import type { PlayerSeasonsResponse } from "@hype/contracts/progression";
import type { Route } from "next";
import Link from "next/link";

import { SeasonRankBadge, seasonRankLabel } from "./season-rank-badge";

/**
 * The places a player was paid for in the top 100 of past seasons, newest
 * first, as rank badges next to their name. Each links to that season's
 * final standings.
 */
export function SeasonRankBadges({
	badgeClassName = "h-11 w-auto",
	ranks,
}: {
	/** The badges' size: smaller in the profile card (#808). */
	badgeClassName?: string;
	/** The places to show (`useSeasonRanks`). */
	ranks: PlayerSeasonsResponse["ranks"];
}) {
	return (
		<span className="inline-flex items-center gap-1">
			{ranks.map((r) => (
				<Link
					aria-label={seasonRankLabel(r.rank, r.season)}
					className="inline-flex rounded-sm outline-none transition-transform hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-ring"
					href={`/leaderboards/seasons?season=${r.season.number}` as Route}
					key={r.season.number}
					title={seasonRankLabel(r.rank, r.season)}
				>
					<SeasonRankBadge
						className={badgeClassName}
						rank={r.rank}
						season={r.season}
						size="sm"
					/>
				</Link>
			))}
		</span>
	);
}
