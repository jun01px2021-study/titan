import type { CrashRound } from "@hype/contracts/crash";
import { crashText } from "@hype/contracts/crash-rules";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { TableRoundPanel } from "../tables/round-panel";
import { UserChip } from "../user-chip";

/** Players shown; the server sends the most coins first. */
const SHOWN = 12;

/** Who is in the open round and who got out, and the hash of its crash point. */
export function RoundPanel({ round }: { round: CrashRound }) {
	const more = round.players.length - SHOWN;
	return (
		<TableRoundPanel
			fairPath="/arcade/crash/fair"
			hashLabel="Hash of the crash point"
			note="The crash point is fixed before the first bet. After the crash you can"
			round={round}
		>
			{round.players.length === 0 ? (
				<p className="text-muted-foreground">No bets in this round yet.</p>
			) : (
				<ul className="space-y-2">
					{round.players.slice(0, SHOWN).map(({ cashout, coins, user }) => (
						<li
							className="flex items-center justify-between gap-3"
							key={user.id}
						>
							<UserChip marks={false} user={user} />
							<span className="flex shrink-0 items-center gap-2">
								{cashout === null ? null : (
									<span className="font-medium text-success text-xs tabular-nums">
										<span className="sr-only">Cashed out at </span>
										{crashText(cashout)}
									</span>
								)}
								<CurrencyAmount amount={coins} currency="luckycoins" />
							</span>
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
