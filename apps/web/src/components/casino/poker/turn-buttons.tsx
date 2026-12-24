import type { PokerSeat, PokerView } from "@hype/contracts/poker";
import {
	POKER_LIMITS,
	type PokerOptions,
	type PokerPlay,
} from "@hype/contracts/poker-rules";
import { Button } from "@hype/ui/components/button";
import { type ReactNode, useState } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { playSfx } from "@/lib/sfx";
import { TurnPart } from "../tables/turn-part";
import { useTimeUp } from "../tables/use-round-clock";
import { RaisePanel } from "./raise-panel";
import { potsAt } from "./table-state";
import { useMakeMove } from "./use-poker";

const MOVE_BUTTON = "h-12 min-w-0 flex-1 flex-col gap-0 px-1";

/** A move over what it costs. */
function MoveText({ children, coins }: { children: ReactNode; coins: number }) {
	return (
		<>
			<span>{children}</span>
			{coins > 0 ? (
				<CurrencyAmount
					amount={coins}
					className="font-normal text-xs"
					currency="luckycoins"
				/>
			) : null}
		</>
	);
}

const callWords = (call: number, stack: number): string => {
	if (call === 0) {
		return "Check";
	}
	return call === stack ? "All in" : "Call";
};

/** Fold, check or call, and raise. Mounted anew for each turn. */
export function TurnButtons({
	clockOffset,
	options,
	seat,
	view,
}: {
	clockOffset: number;
	options: PokerOptions;
	/** The viewer's chair. */
	seat: PokerSeat;
	view: PokerView;
}) {
	const { round, table } = view;
	const [raises, setRaises] = useState(false);
	const [back, setBack] = useState(false);
	const move = useMakeMove();
	const timeUp = useTimeUp(round.endsAt, clockOffset);
	const locked = timeUp || move.isPending;
	const sent = move.isPending ? move.variables?.move : undefined;
	const send = (next: PokerPlay, to?: number) => {
		if (next === "call" || next === "raise") {
			playSfx("coin");
		}
		const { number, step } = round;
		move.mutate({ move: next, round: number, step, table, to });
	};
	if (raises) {
		return (
			<RaisePanel
				busy={sent === "raise"}
				high={round.high}
				locked={locked}
				onBack={() => {
					setBack(true);
					setRaises(false);
				}}
				onRaise={(to) => send("raise", to)}
				options={options}
				pot={potsAt(round.seats, true).total}
				step={POKER_LIMITS[table].small}
			/>
		);
	}
	const { call, max, min } = options;
	const only = min === max;
	const opens = round.high === 0 ? "Bet" : "Raise";
	const raiseWord = only ? "All in" : opens;
	const passes = call === 0 ? "check" : "call";
	return (
		<TurnPart asked={back} label="Your turn">
			<div className="flex gap-2">
				<Button
					busy={sent === "fold"}
					className={MOVE_BUTTON}
					disabled={locked}
					onClick={() => send("fold")}
					size="lg"
					variant="secondary"
				>
					Fold
				</Button>
				<Button
					busy={sent === passes}
					className={MOVE_BUTTON}
					disabled={locked}
					onClick={() => send(passes)}
					size="lg"
				>
					<MoveText coins={call}>{callWords(call, seat.stack)}</MoveText>
				</Button>
				{min > 0 ? (
					<Button
						aria-expanded={only ? undefined : false}
						busy={sent === "raise"}
						className={MOVE_BUTTON}
						disabled={locked}
						onClick={() => (only ? send("raise", max) : setRaises(true))}
						size="lg"
						variant="secondary"
					>
						<MoveText coins={only ? max : 0}>{raiseWord}</MoveText>
					</Button>
				) : null}
			</div>
		</TurnPart>
	);
}
