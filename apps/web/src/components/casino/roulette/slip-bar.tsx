"use client";

import {
	type RouletteStake,
	type RouletteTable,
	rouletteTotal,
} from "@hype/contracts/roulette-rules";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { useState } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { SlipRow, TableBar } from "../tables/slip-bar";
import { chipText, ROULETTE_CHIPS } from "./board";

/** What is in the bar's second row on the left. */
function SlipText({ placed, waiting }: { placed: number; waiting: number }) {
	if (waiting > 0) {
		return (
			<>
				<CurrencyAmount amount={waiting} currency="luckycoins" /> to place
			</>
		);
	}
	if (placed > 0) {
		return (
			<>
				<CurrencyAmount amount={placed} currency="luckycoins" /> on the board
			</>
		);
	}
	return "Pick a chip and tap the board.";
}

/**
 * The chips and the slip under the board, kept in reach while they are used. Nothing is paid until
 * "Place bets".
 */
export function SlipBar({
	busy,
	chip,
	locked,
	onChip,
	onClear,
	onPlace,
	onRepeat,
	onUndo,
	placed,
	signedIn,
	slip,
	table,
}: {
	busy: boolean;
	chip: number;
	locked: boolean;
	onChip: (chip: number) => void;
	onClear: () => void;
	onPlace: () => void;
	/** Null when there is no earlier bet to repeat. */
	onRepeat: (() => void) | null;
	onUndo: () => void;
	placed: number;
	signedIn: boolean;
	slip: readonly RouletteStake[];
	table: RouletteTable;
}) {
	const waiting = rouletteTotal(slip);
	// The bar comes along once there is something to place, or a chip is picked:
	// before that it would only cover numbers of the board.
	const [chose, setChose] = useState(false);
	return (
		<TableBar atEnd still={waiting === 0 && !chose}>
			<ToggleGroup
				aria-label="Chip"
				className="w-full"
				onValueChange={(value) => {
					const [next] = value as string[];
					if (next) {
						setChose(true);
						onChip(Number(next));
					}
				}}
				spacing={1}
				value={[String(chip)]}
			>
				{ROULETTE_CHIPS[table].map((coins) => (
					<ToggleGroupItem
						aria-label={`${coins} lucky coins`}
						className="h-10 flex-1 bg-tint font-semibold tabular-nums hover:bg-tint-strong aria-pressed:bg-brand aria-pressed:text-brand-foreground"
						key={coins}
						value={String(coins)}
					>
						{chipText(coins)}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			<SlipRow
				busy={busy}
				filled={waiting > 0}
				locked={locked}
				onClear={onClear}
				onPlace={onPlace}
				onRepeat={onRepeat}
				onUndo={onUndo}
				placeLabel="Place bets"
				signedIn={signedIn}
			>
				<SlipText placed={placed} waiting={waiting} />
			</SlipRow>
		</TableBar>
	);
}
