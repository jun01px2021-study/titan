import {
	COLOURED_GEM_CHANGE_MAX,
	COLOURED_GEM_CHANGE_RATE,
	type GemColour,
} from "@hype/contracts/coloured-gem-rules";
import type { ColouredGemSummary } from "@hype/contracts/coloured-gems";

const WHOLE = /^\d{1,6}$/;

/** The player's row of one colour; zero when the answer has none. */
export const gemsOf = (
	summary: ColouredGemSummary | undefined,
	colour: GemColour
): { balance: number; earnedToday: number } =>
	summary?.colours.find((row) => row.colour === colour) ?? {
		balance: 0,
		earnedToday: 0,
	};

/** The most gems of another colour that `balance` gems change into. */
export const mostFor = (balance: number): number =>
	Math.min(
		COLOURED_GEM_CHANGE_MAX,
		Math.floor(Math.max(0, balance) / COLOURED_GEM_CHANGE_RATE)
	);

/**
 * What the typed amount costs, or null when it can't be changed: no whole
 * number, none, or more than the balance pays for.
 */
export function changeQuote(
	typed: string,
	balance: number
): { amount: number; cost: number } | null {
	const text = typed.trim();
	const amount = WHOLE.test(text) ? Number(text) : 0;
	return amount > 0 && amount <= mostFor(balance)
		? { amount, cost: amount * COLOURED_GEM_CHANGE_RATE }
		: null;
}
