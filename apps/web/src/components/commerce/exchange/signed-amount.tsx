import type { LedgerCurrency } from "@hype/contracts/ledger";

import { CurrencyAmount } from "@/components/core/currency-amount";

function signOf(delta: number): "" | "+" | "-" {
	if (delta === 0) {
		return "";
	}
	return delta > 0 ? "+" : "-";
}

/** What a balance gained or lost: the icon and "+$4.50", "-300" or "0". */
export function SignedAmount({
	currency,
	delta,
}: {
	currency: LedgerCurrency;
	delta: number;
}) {
	return (
		<CurrencyAmount
			amount={Math.abs(delta)}
			currency={currency}
			sign={signOf(delta)}
		/>
	);
}
