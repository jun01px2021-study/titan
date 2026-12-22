import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { formatCredits } from "@/lib/format";

/**
 * A sentence of `dropWords` or `takeWords` with each of `amounts` (cents)
 * drawn as the credits icon and number instead of "$4.50 credits".
 */
export function CreditWords({
	amounts,
	text,
}: {
	amounts: readonly number[];
	text: string;
}): ReactNode {
	const spoken = (cents: number) => formatCredits(cents, { unit: true });
	const found = amounts.find((cents) => text.includes(spoken(cents)));
	if (found === undefined) {
		return text;
	}
	const at = text.indexOf(spoken(found));
	return (
		<>
			<CreditWords amounts={amounts} text={text.slice(0, at)} />
			<CurrencyAmount amount={found} currency="credits" />
			<CreditWords
				amounts={amounts}
				text={text.slice(at + spoken(found).length)}
			/>
		</>
	);
}
