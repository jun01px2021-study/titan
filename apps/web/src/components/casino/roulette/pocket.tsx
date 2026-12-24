import {
	ROULETTE_TABLE_NAMES,
	type RouletteStake,
	type RouletteTable,
	rouletteColour,
	rouletteSpot,
} from "@hype/contracts/roulette-rules";
import { cn } from "@hype/ui/lib/utils";

import "./roulette.css";
import { pocketWords } from "./board";

/** A winning number on its colour, named for screen readers. */
export function Pocket({
	className,
	pocket,
}: {
	className?: string;
	pocket: number;
}) {
	return (
		<span
			className={cn(
				"roulette-tone inline-flex h-7 min-w-8 shrink-0 items-center justify-center rounded-md px-1.5 font-semibold text-sm tabular-nums",
				className
			)}
			data-roulette={rouletteColour(pocket)}
			title={pocketWords(pocket)}
		>
			<span aria-hidden="true">{pocket}</span>
			<span className="sr-only">{pocketWords(pocket)}</span>
		</span>
	);
}

/** "Red, Number 17 and 3 more". */
export function betWords(bets: readonly RouletteStake[]): string {
	const names = bets.map((bet) => rouletteSpot(bet.spot)?.label ?? bet.spot);
	const shown = names.slice(0, 3).join(", ");
	return names.length > 3 ? `${shown} and ${names.length - 3} more` : shown;
}

/** "Scrap round 12". */
export const roundName = (table: RouletteTable, number: number): string =>
	`${ROULETTE_TABLE_NAMES[table]} round ${number}`;
