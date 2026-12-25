// How the rewards of a win run (./win-run.ts) are written.
import { fullNumber } from "./number-format";

/** "1 win", "4 wins". */
export const countWord = (count: number, one: string, many: string): string =>
	`${fullNumber(count)} ${count === 1 ? one : many}`;

/** "5,000 XP, 125 gems and a Rare Chest". */
export function prizeText(prize: {
	chest: string | null;
	gems: number;
	xp: number;
}): string {
	const parts = [
		`${fullNumber(prize.xp)} XP`,
		...(prize.gems > 0 ? [countWord(prize.gems, "gem", "gems")] : []),
		...(prize.chest ? [`a ${prize.chest} Chest`] : []),
	];
	const last = parts.pop() ?? "";
	return parts.length > 0 ? `${parts.join(", ")} and ${last}` : last;
}
