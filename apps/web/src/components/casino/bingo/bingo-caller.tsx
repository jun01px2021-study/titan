"use client";

import type { BingoPrize, BingoRound } from "@hype/contracts/bingo";
import {
	BINGO_COLUMN_RANGE,
	BINGO_LETTERS,
	BINGO_NUMBERS,
} from "@hype/contracts/bingo-rules";
import { Card, CardContent } from "@hype/ui/components/card";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { countLabel, formatDuration } from "../format";
import { useSecondsLeft } from "../tables/use-round-clock";
import { UserChip } from "../user-chip";
import { BingoBall } from "./bingo-ball";

/** Balls shown beside the one that was called last. */
const BEFORE = 4;
const COLUMN = Array.from({ length: BINGO_COLUMN_RANGE }, (_, i) => i + 1);

/** Ticks down to the draw. */
function StartClock({
	clockOffset,
	startsAt,
}: {
	clockOffset: number;
	startsAt: string;
}) {
	const left = useSecondsLeft(startsAt, clockOffset) ?? 0;
	return (
		<div className="py-3 text-center">
			<p className="text-muted-foreground">Next draw in</p>
			<p
				className="font-bold text-4xl tabular-nums tracking-tight"
				suppressHydrationWarning
			>
				{left > 0 ? formatDuration(left) : "Starting"}
			</p>
			<p className="text-muted-foreground text-sm">
				Draws start on the hour and on the half hour.
			</p>
		</div>
	);
}

/** The number that was called last, and the ones before it. */
function Balls({ drawn }: { drawn: readonly number[] }) {
	const latest = drawn.at(-1);
	if (latest === undefined) {
		return (
			<p className="py-10 text-center text-muted-foreground">
				The first number comes now.
			</p>
		);
	}
	const before = drawn.slice(-1 - BEFORE, -1).reverse();
	return (
		<div className="flex items-center justify-center gap-4 py-2">
			<BingoBall className="bingo-pop" key={latest} number={latest} size="lg" />
			<div className="space-y-2">
				<p className="text-muted-foreground text-sm tabular-nums">
					Number {drawn.length} of {BINGO_NUMBERS}
				</p>
				{before.length > 0 ? (
					<ol aria-label="Numbers before it" className="flex gap-1.5">
						{before.map((number) => (
							<li key={number}>
								<BingoBall number={number} />
							</li>
						))}
					</ol>
				) : null}
			</div>
		</div>
	);
}

/** All 75 numbers; the ones that are out light up. */
function NumberBoard({ drawn }: { drawn: readonly number[] }) {
	const out = new Set(drawn);
	return (
		<>
			<div aria-hidden className="bingo-board">
				{BINGO_LETTERS.map((letter, row) => (
					<div className="bingo-board-row" data-letter={letter} key={letter}>
						<span className="bingo-board-letter">{letter}</span>
						{COLUMN.map((place) => {
							const number = row * BINGO_COLUMN_RANGE + place;
							return (
								<span
									className="bingo-board-number"
									data-out={out.has(number) || undefined}
									key={number}
								>
									{number}
								</span>
							);
						})}
					</div>
				))}
			</div>
			{drawn.length > 0 ? (
				<p className="sr-only">Numbers so far: {drawn.join(", ")}</p>
			) : null}
		</>
	);
}

/** A prize: how much, and who has it once it is won. */
export function PrizeRow({
	coins,
	label,
	prize,
}: {
	coins: number;
	label: string;
	prize: BingoPrize | null;
}) {
	const more = prize ? prize.winners - prize.players.length : 0;
	return (
		<div className="bingo-prize" data-won={prize ? "" : undefined}>
			<dt className="text-sm">{label}</dt>
			<dd className="font-bold text-lg">
				<CurrencyAmount amount={coins} currency="luckycoins" />
			</dd>
			{prize ? (
				<dd className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
					{prize.players.map((user) => (
						<UserChip key={user.id} marks={false} user={user} />
					))}
					{more > 0 ? <span>and {more} more</span> : null}
					<span className="text-muted-foreground">
						{prize.winners > 1 ? "shared, " : ""}after {prize.ball} numbers
					</span>
				</dd>
			) : null}
		</div>
	);
}

/** The draw: the clock or the numbers, the two prizes and who plays. */
export function BingoCaller({
	clockOffset,
	round,
}: {
	clockOffset: number;
	round: BingoRound;
}) {
	const { cards, drawn, full, line, phase, players, pot } = round;
	return (
		<Card className="self-start">
			<CardContent className="space-y-4">
				{phase === "draw" ? (
					<Balls drawn={drawn} />
				) : (
					<StartClock clockOffset={clockOffset} startsAt={round.startsAt} />
				)}
				<NumberBoard drawn={drawn} />
				<dl className="space-y-2">
					<PrizeRow coins={pot.line} label="First full line" prize={line} />
					<PrizeRow coins={pot.full} label="First full card" prize={full} />
				</dl>
				<p className="text-muted-foreground text-sm">
					{countLabel(players, "player", "players")} with{" "}
					{countLabel(cards, "card", "cards")}
				</p>
			</CardContent>
		</Card>
	);
}
