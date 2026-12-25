// The sums of the Coloured gems page: balances, and what the swap card says
// for gems of one colour into another (#184, #2026). Tested in
// gem-math.test.ts.
import {
	COLOURED_GEM_CHANGE_MAX,
	COLOURED_GEM_CHANGE_RATE,
	COLOURED_GEMS,
	type ColouredGemCurrency,
	GEM_COLOURS,
	type GemColour,
} from "@hype/contracts/coloured-gem-rules";
import type { ColouredGemSummary } from "@hype/contracts/coloured-gems";

import { formatNumberFull } from "@/lib/format";

import type { Balances, Pair } from "../swap/pairs";
import {
	assetText,
	type Choice,
	cleanAmount,
	type SwapQuote,
} from "../swap/quote";

/** The player's row of one colour; zero when the answer has none. */
export const gemsOf = (
	summary: ColouredGemSummary | undefined,
	colour: GemColour
): { balance: number; earnedToday: number } =>
	summary?.colours.find((row) => row.colour === colour) ?? {
		balance: 0,
		earnedToday: 0,
	};

/** The four balances, as the swap card takes them. */
export const gemBalances = (summary: ColouredGemSummary): Balances =>
	Object.fromEntries(
		GEM_COLOURS.map((colour) => [
			COLOURED_GEMS[colour].currency,
			gemsOf(summary, colour).balance,
		])
	);

/** Gems of `from` into gems of `to`. */
export interface ColourPair extends Pair {
	from: GemColour;
	get: ColouredGemCurrency;
	pay: ColouredGemCurrency;
	to: GemColour;
}

/** Every colour into every other one; red into blue is first. */
export const COLOUR_PAIRS: readonly ColourPair[] = GEM_COLOURS.flatMap((from) =>
	GEM_COLOURS.filter((to) => to !== from).map((to) => ({
		from,
		get: COLOURED_GEMS[to].currency,
		kind: "colour" as const,
		pay: COLOURED_GEMS[from].currency,
		to,
	}))
);

/** The most gems one change takes: whole changes that `balance` pays for. */
const mostOf = (balance: number): number =>
	Math.min(
		COLOURED_GEM_CHANGE_MAX,
		Math.floor(Math.max(0, balance) / COLOURED_GEM_CHANGE_RATE)
	) * COLOURED_GEM_CHANGE_RATE;

/** Why `amount` gems can't change; null when they can. */
function whyNot(
	{ get, pay }: ColourPair,
	amount: number,
	balance: number
): string | null {
	const max = mostOf(balance);
	const rate = COLOURED_GEM_CHANGE_RATE;
	if (amount > balance) {
		return `You have ${assetText(pay, balance)}.`;
	}
	if (amount > rate * COLOURED_GEM_CHANGE_MAX) {
		return `The most in one change is ${assetText(pay, max)}.`;
	}
	const below = amount - (amount % rate);
	if (below === amount) {
		return null;
	}
	const fits = [below, below + rate]
		.filter((each) => each > 0 && each <= max)
		.map(formatNumberFull);
	return `${assetText(pay, rate)} make ${assetText(get, 1)}, so pay ${fits.join(" or ")}.`;
}

/** Both sides for the typed gems, and why they can't change. */
export function colourQuote(
	pair: ColourPair,
	raw: string,
	balance: number
): SwapQuote {
	const amount = Number(cleanAmount(raw));
	const max = mostOf(balance);
	const closed = max === 0;
	const reason = closed
		? `You need ${assetText(pair.pay, COLOURED_GEM_CHANGE_RATE)} for ${assetText(pair.get, 1)}. You have ${formatNumberFull(balance)}.`
		: whyNot(pair, amount, balance);
	return {
		amount,
		closed,
		get:
			amount % COLOURED_GEM_CHANGE_RATE === 0
				? amount / COLOURED_GEM_CHANGE_RATE
				: 0,
		max,
		pay: amount,
		ready: reason === null && amount > 0,
		reason,
	};
}

/** Gems to receive that are one tap away. */
const STEPS = [1, 5, 10, 30];

/** The same steps as the Exchange, in gems to pay. */
export const colourChoices = (max: number): Choice[] =>
	STEPS.map((step) => step * COLOURED_GEM_CHANGE_RATE)
		.filter((amount) => amount <= max)
		.map((amount) => ({
			amount,
			label: formatNumberFull(amount),
			note: null,
		}));
