import { Fragment, type ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { countLabel } from "@/lib/format";

import type { OfferSide } from "./types";

/** The words before part `index` of `count`: "a, b and c". */
function joiner(index: number, count: number): string {
	if (index === 0) {
		return "";
	}
	return index === count - 1 ? " and " : ", ";
}

/**
 * What one side of a trade gives, in a sentence: "2 items, [coin] $1.50 and
 * [gem] 10", or "nothing". `describeSide` is the plain text form of it, for
 * toasts.
 */
export function SideWords({
	side,
}: {
	side: Pick<OfferSide, "credits" | "gems"> & { items: readonly unknown[] };
}) {
	const parts: { key: string; node: ReactNode }[] = [];
	if (side.items.length > 0) {
		parts.push({ key: "items", node: countLabel(side.items.length, "item") });
	}
	if (side.credits > 0) {
		parts.push({
			key: "credits",
			node: <CurrencyAmount amount={side.credits} currency="credits" />,
		});
	}
	if (side.gems > 0) {
		parts.push({
			key: "gems",
			node: <CurrencyAmount amount={side.gems} currency="gems" />,
		});
	}
	if (parts.length === 0) {
		return "nothing";
	}
	return parts.map(({ key, node }, index) => (
		<Fragment key={key}>
			{joiner(index, parts.length)}
			{node}
		</Fragment>
	));
}
