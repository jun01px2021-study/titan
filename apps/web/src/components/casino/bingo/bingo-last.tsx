import type { BingoPastRound, BingoSeat } from "@hype/contracts/bingo";
import {
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import Link from "next/link";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { RelativeTime } from "@/components/site/relative-time";
import { PrizeRow } from "./bingo-caller";

/** The draw before this one: who won, and what the viewer got. */
export function BingoLast({
	mine,
	round,
}: {
	mine: BingoSeat | null;
	round: BingoPastRound;
}) {
	return (
		<Card className="self-start">
			<CardHeader>
				<CardTitle>Last draw</CardTitle>
				<CardAction className="text-muted-foreground text-sm">
					<RelativeTime date={round.settledAt} />
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-3">
				{mine && mine.payout > 0 ? (
					<p className="font-medium text-success">
						You won{" "}
						<CurrencyAmount amount={mine.payout} currency="luckycoins" />
					</p>
				) : null}
				{mine && mine.payout === 0 ? (
					<p className="text-muted-foreground">
						{mine.won.length > 0
							? "You were first, but the pot was empty."
							: "No win for your cards."}
					</p>
				) : null}
				<dl className="space-y-2">
					<PrizeRow
						coins={round.line.coins}
						label="First full line"
						prize={round.line}
					/>
					<PrizeRow
						coins={round.full.coins}
						label="First full card"
						prize={round.full}
					/>
				</dl>
				<Link
					className="text-sm underline underline-offset-2"
					href="/arcade/bingo/history"
				>
					All draws
				</Link>
			</CardContent>
		</Card>
	);
}
