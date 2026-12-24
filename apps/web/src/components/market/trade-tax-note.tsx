import { afterTradeTax, tradeTaxOf } from "@hype/contracts/trade-tax-limits";

import { SideWords } from "./side-words";
import type { OfferSide } from "./types";

/**
 * What is left of the credits and gems on one side after the trade tax (#147),
 * for whoever gets them. Nothing while no tax is taken.
 */
export function TradeTaxNote({
	amounts,
	percent = 0,
	receiver,
}: {
	amounts: Pick<OfferSide, "credits" | "gems">;
	percent?: number;
	/** "You get" or "They get". */
	receiver: string;
}) {
	const tax = tradeTaxOf(amounts, percent);
	if (tax.credits === 0 && tax.gems === 0) {
		return null;
	}
	return (
		<p className="text-muted-foreground text-xs">
			{receiver}{" "}
			<SideWords side={{ ...afterTradeTax(amounts, percent), items: [] }} />{" "}
			after the {percent}% trade tax.
		</p>
	);
}
