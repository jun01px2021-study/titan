"use client";

import type { SaleRules } from "@hype/contracts/commerce";
import { hasActivePlus } from "@hype/contracts/plus-support";

import { useMe } from "@/hooks/use-me";

export type SaleBlock = "ended" | "notYet" | "plus" | "soldOut";

/** What a buy button reads while a rule keeps the player from buying. */
export const SALE_BLOCK_TEXT: Record<SaleBlock, string> = {
	ended: "Sale ended",
	notYet: "Not on sale yet",
	plus: "Titan+ only",
	soldOut: "Sold out",
};

/**
 * Why this player cannot buy the item now (#1811, #312), or null when they can.
 * Only for the buttons: the server checks the same rules on every purchase.
 */
export function useSaleBlock(rules: SaleRules | undefined): SaleBlock | null {
	const { data: me } = useMe();
	if (!rules) {
		return null;
	}
	if (rules.left === 0) {
		return "soldOut";
	}
	if (rules.endsAt !== null && Date.parse(rules.endsAt) <= Date.now()) {
		return "ended";
	}
	if (rules.startsAt !== null && Date.parse(rules.startsAt) > Date.now()) {
		return "notYet";
	}
	return rules.plusOnly && !hasActivePlus(me?.profile?.plusUntil)
		? "plus"
		: null;
}
