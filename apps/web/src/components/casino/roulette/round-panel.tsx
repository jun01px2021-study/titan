import type { RouletteRound } from "@hype/contracts/roulette";
import {
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import Link from "next/link";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { UserChip } from "../user-chip";

/** Players shown; the server sends the most coins first. */
const SHOWN = 12;

/** Who plays the open round, and the hash that fixes its result. */
export function RoundPanel({ round }: { round: RouletteRound }) {
	const more = round.players.length - SHOWN;
	return (
		<Card className="self-start">
			<CardHeader>
				<CardTitle>Round {round.number}</CardTitle>
				{round.coins > 0 ? (
					<CardAction className="font-semibold">
						<CurrencyAmount amount={round.coins} currency="luckycoins" />
					</CardAction>
				) : null}
			</CardHeader>
			<CardContent className="space-y-4">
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
				<dl className="space-y-1.5 text-muted-foreground text-xs">
					<div>
						<dt>Hash of the result</dt>
						<dd className="break-all text-foreground">{round.hash}</dd>
					</div>
					<div>
						<dt>Public seed</dt>
						<dd className="break-all text-foreground">{round.publicSeed}</dd>
					</div>
				</dl>
				<p className="text-muted-foreground text-xs">
					The number is fixed before the first bet. After the spin you can{" "}
					<Link
						className="text-foreground underline underline-offset-2"
						href={`/arcade/roulette/fair?hash=${round.hash}`}
					>
						check this round
					</Link>
					.
				</p>
			</CardContent>
		</Card>
	);
}
