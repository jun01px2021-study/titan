import {
	BALANCE_LIST_IDS,
	type BalanceListId,
} from "@hype/contracts/balance/lists";
import type {
	BalanceSuggestionPage,
	BalanceSuggestionView,
} from "@hype/contracts/balance/suggestions";

import { apiGet } from "@/lib/api";

/** How many suggestions each weapon list has in this state. Server only. */
export async function balanceTotals(
	view: BalanceSuggestionView
): Promise<Record<BalanceListId, number>> {
	const pages = await Promise.all(
		BALANCE_LIST_IDS.map((list) =>
			apiGet<BalanceSuggestionPage>(`/api/balance/${list}/suggestions`, {
				view,
			})
		)
	);
	return Object.fromEntries(
		BALANCE_LIST_IDS.map((list, at) => [list, pages[at]?.total ?? 0])
	) as Record<BalanceListId, number>;
}
