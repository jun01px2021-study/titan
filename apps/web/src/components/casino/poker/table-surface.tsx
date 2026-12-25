"use client";

import type { PokerView } from "@hype/contracts/poker";
import { Card, CardContent } from "@hype/ui/components/card";
import { type CSSProperties, type ReactNode, useState } from "react";

import { PokerBoard } from "./poker-board";
import { Chair } from "./poker-seat";
import { type ShownTable, slotOf, winningCards } from "./table-state";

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

/** The felt and the six chairs, at a real table and at the practice table. */
export function TableSurface({
	cards,
	clockOffset,
	head,
	onPick,
	picked,
	shown,
	status,
	view,
}: {
	/** The viewer's two cards, or empty. */
	cards: readonly string[];
	clockOffset: number;
	/** What stands above the table. */
	head: ReactNode;
	/** Null when the viewer cannot sit down. */
	onPick: ((place: number) => void) | null;
	/** The chair the viewer wants, or null. */
	picked: number | null;
	shown: ShownTable;
	/** The line on the table where no clock runs. */
	status?: string;
	view: PokerView;
}) {
	const { board, chairs, ended, number } = shown;
	const { mine } = view;
	const from = useDealtBefore(shown);
	const late = Math.max(0, board.length - from) * BOARD_PACE;
	const win = ended ? winningCards(ended) : null;
	const places = chairs
		.map((seat, place) => ({ place, seat }))
		.sort((a, b) => slotOf(a.place, mine) - slotOf(b.place, mine));
	return (
		<Card>
			<CardContent
				className="space-y-4"
				style={{ "--late": `${late}s` } as CSSProperties}
			>
				{head}
				<div className="poker-room">
					<div className="poker-table">
						<PokerBoard
							clockOffset={clockOffset}
							delayOf={(at) => Math.max(0, at - from) * BOARD_PACE}
							shown={shown}
							status={status}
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
									onPick={onPick}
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
	);
}
