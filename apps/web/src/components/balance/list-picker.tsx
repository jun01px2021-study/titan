"use client";

// Which balance list the votes page is about; a pick opens that list.
import type { BalanceListId } from "@hype/contracts/balance/lists";
import { useRouter } from "next/navigation";

import { BalanceListSelect, type BalanceTotals } from "./list-select";
import { votesHref } from "./suggestions/vote-links";

export function BalanceListPicker({
	list,
	totals,
}: {
	list: BalanceListId;
	/** How many votes run in each list. */
	totals?: BalanceTotals;
}) {
	const router = useRouter();
	return (
		<BalanceListSelect
			list={list}
			onPick={(next) => router.push(votesHref(next), { scroll: false })}
			totals={totals}
		/>
	);
}
