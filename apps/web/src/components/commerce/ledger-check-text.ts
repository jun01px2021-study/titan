// What the staff ledger check says about a balance that does not match, with
// every number in full: "16.3K vs 16.3K, off by +0" reads as no difference
// (titan#1556). The amounts carry their unit, so `CurrencyText` draws them.
import type { LedgerCurrency } from "@hype/contracts/ledger";
import type { LedgerCheckFlag } from "@hype/contracts/ledger-check";

import { currencyWords } from "@/components/core/currency-words";

const signed = (currency: LedgerCurrency, delta: number): string =>
	`${delta < 0 ? "-" : "+"}${currencyWords(currency, Math.abs(delta))}`;

/**
 * "16,312 XP vs 16,300 XP in the ledger, off by +12 XP". When the rows do add up to
 * the balance and only the newest row holds another one, it says so.
 */
export function mismatchText({
	balance,
	currency,
	last,
	ledger,
}: Pick<LedgerCheckFlag, "balance" | "currency" | "last" | "ledger">): string {
	const has = currencyWords(currency, balance);
	if (balance === ledger && last !== null) {
		return `The rows add up to ${has}, but the newest row says the balance is ${currencyWords(currency, last)}`;
	}
	return `${has} vs ${currencyWords(currency, ledger)} in the ledger, off by ${signed(currency, balance - ledger)}`;
}
