import type { LegendsHunt as Hunt } from "@hype/contracts/legends-hunt";
import { Suspense } from "react";

import { LegendsBossStats } from "./legends-boss-stats";
import { LegendsFight } from "./legends-fight";
import { LegendsHuntTime } from "./legends-hunt-time";
import { stageLegend } from "./legends-stage";

/** When the last legend fell, once all seven are beaten. */
function lastFell(hunt: Hunt): string | null {
	if (!hunt.allBeaten) {
		return null;
	}
	let last: string | null = null;
	for (const { beatenAt } of hunt.legends) {
		if (beatenAt && (!last || Date.parse(beatenAt) > Date.parse(last))) {
			last = beatenAt;
		}
	}
	return last;
}

/**
 * Chapter I while Defeat the 7 Legends is on: what the hunt is in two
 * lines, then the boss fight (legends-fight.tsx). The seven legends, each a
 * real titan player with one health pool shared by every game server, follow
 * in the chapter's roster (legends-seven.tsx), each shown once. The boss
 * stats (legends-boss-stats.tsx) close it, shut until opened. Once all seven
 * are beaten it is told as a won fight, with the day the last one fell.
 */
export function LegendsHunt({ hunt }: { hunt: Hunt }) {
	const fell = lastFell(hunt);
	return (
		<div className="rotl-hunt" data-home={hunt.allBeaten ? "" : undefined}>
			<p className="rotl-hunt-lede">
				A boss fight for the whole community. Kills, captures, healing,
				contracts and hits on its giant robot, on every Titan server, all{" "}
				{hunt.allBeaten ? "came" : "come"} off one shared health bar.
				{hunt.allBeaten ? null : (
					<>
						{" "}
						The hunt ends <LegendsHuntTime value={hunt.endsAt} />.
					</>
				)}
				{fell ? (
					<>
						{" "}
						The last legend fell <LegendsHuntTime value={fell} />.
					</>
				) : null}
			</p>

			<LegendsFight legends={hunt.legends} />

			{hunt.legends.length > 0 ? (
				<Suspense>
					<LegendsBossStats
						defaultSlot={
							stageLegend(hunt.legends, new Date())?.legend.slot ??
							hunt.legends[0]?.slot ??
							1
						}
						legends={hunt.legends.map(({ name, numeral, slot, team }) => ({
							name,
							numeral,
							slot,
							team,
						}))}
					/>
				</Suspense>
			) : null}
		</div>
	);
}
