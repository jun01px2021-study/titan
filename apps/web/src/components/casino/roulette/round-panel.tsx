import type { RouletteRound } from "@hype/contracts/roulette";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { TableRoundPanel } from "../tables/round-panel";
import { UserChip } from "../user-chip";

/** Players shown; the server sends the most coins first. */
const SHOWN = 12;

/** Who plays the open round, and the hash that fixes its result. */
export function RoundPanel({ round }: { round: RouletteRound }) {
	const more = round.players.length - SHOWN;
	return (
		<TableRoundPanel
			fairPath="/arcade/roulette/fair"
			hashLabel="Hash of the result"
			note="The number is fixed before the first bet. After the spin you can"
			round={round}
		>
			{round.players.length === 0 ? (
				<p className="text-muted-foreground">No bets in this round yet.</p>
			) : (
				<ul className="space-y-2">
					{round.players.slice(0, SHOWN).map(({ coins, user }) => (
						<li
							className="flex items-center justify-between gap-3"
							key={user.id}
						>
							<UserChip marks={false} user={user} />
							<CurrencyAmount amount={coins} currency="luckycoins" />
						</li>
					))}
				</ul>
			)}
			{more > 0 ? (
				<p className="text-muted-foreground text-xs">and {more} more</p>
			) : null}
		</TableRoundPanel>
	);
}
