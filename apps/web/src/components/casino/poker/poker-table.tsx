"use client";

import type { PokerView } from "@hype/contracts/poker";
import { POKER_LIMITS, POKER_SEATS } from "@hype/contracts/poker-rules";
import { Card, CardContent } from "@hype/ui/components/card";
import type { Route } from "next";
import Link from "next/link";
import { type CSSProperties, useState } from "react";

import { SfxToggle } from "@/components/core/micro/sfx-toggle";
import { useMe } from "@/hooks/use-me";
import { formatNumber } from "@/lib/format";
import { TableRoundPanel } from "../tables/round-panel";
import { ActionBar } from "./action-bar";
import { PokerBoard } from "./poker-board";
import { Chair } from "./poker-seat";
import {
	potsAt,
	type ShownTable,
	shownTable,
	slotOf,
	winningCards,
} from "./table-state";
import { useLostChair, useOwnCards, useTableNews } from "./use-poker";

/** Between two cards that come to the table together, in seconds. */
const BOARD_PACE = 0.25;

/**
 * How many cards of the board were there before the last ones came. Everything
 * that is on the table at the first look lies there without a delay.
 */
function useDealtBefore({ board, number }: ShownTable): number {
	const [dealt, setDealt] = useState({
		from: board.length,
		length: board.length,
		number,
	});
	if (dealt.number === number && dealt.length === board.length) {
		return dealt.from;
	}
	const from = dealt.number === number ? dealt.length : 0;
	setDealt({ from, length: board.length, number });
	return from;
}

function TableHead({ view }: { view: PokerView }) {
	const { big, max, min, small } = POKER_LIMITS[view.table];
	return (
		<div className="flex items-start justify-between gap-2">
			<p className="min-w-0 text-muted-foreground text-xs">
				Texas hold'em without a limit. Blinds {formatNumber(small)} and{" "}
				{formatNumber(big)}, sit down with {formatNumber(min)} to{" "}
				{formatNumber(max)}.{" "}
				<Link
					className="underline underline-offset-2"
					href={"/docs/casino/poker" as Route}
				>
					How to play
				</Link>
			</p>
			<SfxToggle />
		</div>
	);
}

/** One table: the board, six chairs and what to do now. Mounted per table. */
export function PokerTableView({
	clockOffset,
	view,
}: {
	clockOffset: number;
	view: PokerView;
}) {
	const { mine, round, table } = view;
	const me = useMe();
	const shown = shownTable(view);
	const { board, chairs, ended, number } = shown;
	const cards = useOwnCards({
		number,
		playing: round.playing,
		seat: mine === null ? null : (chairs[mine] ?? null),
		table,
	});
	useTableNews(view, cards);
	const { leaves, lost } = useLostChair(mine);
	const [picked, setPicked] = useState<number | null>(null);
	if (mine !== null && picked !== null) {
		setPicked(null);
	}
	const from = useDealtBefore(shown);
	const late = Math.max(0, board.length - from) * BOARD_PACE;
	const win = ended ? winningCards(ended) : null;
	const canSit = Boolean(me.data) && mine === null;
	const places = chairs
		.map((seat, place) => ({ place, seat }))
		.sort((a, b) => slotOf(a.place, mine) - slotOf(b.place, mine));
	return (
		<div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
			<div className="min-w-0 space-y-4">
				<Card>
					<CardContent
						className="space-y-4"
						style={{ "--late": `${late}s` } as CSSProperties}
					>
						<TableHead view={view} />
						<div className="poker-room">
							<div className="poker-table">
								<PokerBoard
									clockOffset={clockOffset}
									delayOf={(at) => Math.max(0, at - from) * BOARD_PACE}
									shown={shown}
									view={view}
									win={win}
								/>
								<ul aria-label="Chairs" className="poker-chairs">
									{places.map(({ place, seat }) => (
										<Chair
											board={board}
											button={shown.button === place}
											clockOffset={clockOffset}
											key={place}
											late={late}
											number={number}
											onPick={canSit ? setPicked : null}
											over={ended !== null}
											ownCards={cards}
											picked={picked === place}
											place={place}
											seat={seat}
											view={view}
											win={win}
										/>
									))}
								</ul>
							</div>
						</div>
					</CardContent>
				</Card>
				<ActionBar
					cards={cards}
					clockOffset={clockOffset}
					lost={lost}
					onLeave={leaves}
					onPick={setPicked}
					picked={picked}
					view={view}
				/>
			</div>
			<TableRoundPanel
				fairPath="/arcade/poker/fair"
				hashLabel="Hash of the deck"
				note="The deck is shuffled before the cards are dealt. After the hand you can"
				round={{
					coins: potsAt(round.seats, true).total,
					hash: round.hash,
					number: round.number,
					publicSeed: round.publicSeed,
				}}
				title="Hand"
			>
				<p className="text-muted-foreground">
					{round.seats.length === 0
						? "Nobody sits at this table yet."
						: `${round.seats.length} of ${POKER_SEATS} chairs taken.`}
				</p>
			</TableRoundPanel>
		</div>
	);
}
