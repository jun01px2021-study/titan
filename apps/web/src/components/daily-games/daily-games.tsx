"use client";

import type { DailyGamesResponse } from "@hype/contracts/daily-games/types";

import { DailyGamesView } from "./daily-games-view";
import { useDailyGames } from "./use-daily-games";

/** The Daily Games page on live data. `now` is the server's clock. */
export function DailyGames({
	initial,
	now,
}: {
	initial: DailyGamesResponse;
	now: number;
}) {
	const daily = useDailyGames(initial, now);
	return (
		<DailyGamesView
			now={daily.now}
			onClaim={daily.claim}
			onClosePlay={daily.closePlay}
			onDismissBonus={daily.dismissBonus}
			onMove={daily.move}
			onStart={daily.start}
			pending={daily.pending}
			play={daily.play}
			publicBonus={daily.publicBonus}
			state={daily.state}
			weeklyBonus={daily.weeklyBonus}
		/>
	);
}
