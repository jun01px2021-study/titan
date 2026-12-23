"use client";

import {
	BALANCE_LIST_IDS,
	type BalanceListId,
	listTitle,
} from "@hype/contracts/balance/lists";
import { OptionSelect } from "@hype/ui/components/option-select";

/** How many suggestions wait in each list. */
export type BalanceTotals = Partial<Record<BalanceListId, number>>;

/** Which weapon list the page is about (#1706). */
export function BalanceListSelect({
	list,
	onPick,
	totals = {},
}: {
	list: BalanceListId;
	onPick: (list: BalanceListId) => void;
	totals?: BalanceTotals;
}) {
	return (
		<OptionSelect
			aria-label="Weapon list"
			className="w-60"
			onValueChange={onPick}
			options={BALANCE_LIST_IDS.map((value) => ({
				label: listTitle(value),
				note: totals[value] ? `${totals[value]} waiting` : null,
				value,
			}))}
			value={list}
		/>
	);
}
