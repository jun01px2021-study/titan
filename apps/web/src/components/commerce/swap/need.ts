// The amount an exchange starts on when the player came from something they
// could not pay (#2057). The need is what they must receive, so the amount
// they give is rounded up. Pure rules, tested in need.test.ts.
import type { NeedCurrency, Pair, SwapNeed } from "./pairs";
import { mostOf, type SwapFacts, swapQuote } from "./quote";

/** Metal for credits comes in packs: the smallest that is enough, or the largest. */
function packFor(cents: number, { trade }: SwapFacts): number {
	const packs = [...(trade?.rates.creditPackages ?? [])].sort(
		(a, b) => a.creditsCents - b.creditsCents
	);
	const pack = packs.find((p) => p.creditsCents >= cents) ?? packs.at(-1);
	return pack?.refined ?? 0;
}

/** What one gem, key or metal gives; 0 while it is not known. */
function rateOf(pair: Pair, { gemCreditCents, trade }: SwapFacts): number {
	if (pair.kind === "convert") {
		return gemCreditCents;
	}
	return (
		(pair.pay === "keys"
			? trade?.rates.gemsPerKey
			: trade?.rates.gemsPerRefined) ?? 0
	);
}

/**
 * What to give so that at least the need comes back, up to the most one order
 * takes. Null when the exchange gives something else or its rate is unknown.
 */
export function needAmount(
	pair: Pair,
	need: SwapNeed,
	facts: SwapFacts
): string | null {
	if (pair.get !== need.currency) {
		return null;
	}
	if (pair.kind === "trade" && pair.get === "credits") {
		const pack = packFor(need.amount, facts);
		return pack > 0 ? String(pack) : null;
	}
	const rate = rateOf(pair, facts);
	const amount =
		rate > 0 ? Math.min(Math.ceil(need.amount / rate), mostOf(pair, facts)) : 0;
	return amount > 0 ? String(amount) : null;
}

/** What the player would receive now; 0 when the exchange can't go on. */
function covers(pair: Pair, need: SwapNeed, facts: SwapFacts): number {
	const quote = swapQuote(pair, needAmount(pair, need, facts) ?? "", facts);
	return quote.ready ? quote.get : 0;
}

/**
 * Another exchange to offer when this one can't give all that is needed: the
 * first that can. Null when this one is enough or no other is.
 */
export function wayFor(
	pair: Pair,
	need: SwapNeed,
	offered: readonly Pair[],
	facts: SwapFacts
): Pair | null {
	if (covers(pair, need, facts) >= need.amount) {
		return null;
	}
	return (
		offered.find(
			(other) =>
				other.get === need.currency && covers(other, need, facts) >= need.amount
		) ?? null
	);
}

/** What is still needed after `gained` came in; null once it is enough. */
export function afterGain(
	need: SwapNeed,
	currency: NeedCurrency,
	gained: number
): SwapNeed | null {
	if (need.currency !== currency) {
		return need;
	}
	const amount = need.amount - gained;
	return amount > 0 ? { ...need, amount } : null;
}
