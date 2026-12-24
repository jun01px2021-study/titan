// The two lines bingo says in the chat of every game server (#220): a minute
// before a draw, and its winners. Both only for a draw with enough players, so
// somebody alone with a card never writes to every server.
import { BINGO_CARD_COINS, type BingoPot } from "@hype/contracts/bingo-rules";

import { globalLineText, lineLooks } from "../social/global-line-text";
import type {
	LinePart,
	LinePlayer,
	LineWords,
} from "../social/global-line-words";
import { queueInGameBroadcast } from "./common";
import type { Session } from "./types";

/** Players a line names of each prize; the rest is "and 3 more". */
const NAMED = 2;

const coins = (amount: number) =>
	`${amount.toLocaleString("en-US")} Lucky Coin${amount === 1 ? "" : "s"}`;

/** The line a minute before the draw, as `sm_ga_chat` takes it. */
export const lastCallLine = (players: number, pot: BingoPot): string =>
	`{titanwhite}Bingo starts in one minute: ${players} players, ${coins(pot.total)} in the pot. One card is free, more cost ${BINGO_CARD_COINS}. {titanblue}titan.tf/arcade/bingo`;

/** "A", "A and B", "A, B and 3 more". */
function names(winners: readonly LinePlayer[]): LinePart[] {
	const named = winners.slice(0, NAMED);
	const more = winners.length - named.length;
	return [
		...named.flatMap((player, index): LinePart[] => {
			const joint = more > 0 ? ", " : " and ";
			return index === 0 ? [{ player }] : [joint, { player }];
		}),
		...(more > 0 ? [` and ${more} more`] : []),
	];
}

const prize = (winners: readonly LinePlayer[], amount: number): LinePart[] => [
	...names(winners),
	winners.length > 1 ? ` share ${coins(amount)}` : ` wins ${coins(amount)}`,
];

/** The words of the line with the winners. */
export const winnersLine =
	(
		full: readonly LinePlayer[],
		line: readonly LinePlayer[],
		pot: Pick<BingoPot, "full" | "line">
	): LineWords =>
	() => [
		"Bingo! ",
		...prize(full, pot.full),
		" for the first full card. ",
		...prize(line, pot.line),
		" for the first line.",
	];

export const sayLastCall = (
	players: number,
	pot: BingoPot,
	session: Session
): Promise<number> =>
	queueInGameBroadcast({ chat: lastCallLine(players, pot) }, session);

/** Queued in the transaction that pays the prizes: said once, or not at all. */
export async function sayWinners(
	words: LineWords,
	session: Session
): Promise<number> {
	const { chat } = globalLineText(words, await lineLooks(words));
	return queueInGameBroadcast({ chat }, session);
}
