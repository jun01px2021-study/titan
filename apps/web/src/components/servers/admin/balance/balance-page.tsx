import {
	BALANCE_LISTS,
	type BalanceListId,
	isBanList,
	isTextList,
	listTitle,
} from "@hype/contracts/balance/lists";
import type { ReactNode } from "react";

import { StaffPage } from "@/components/admin/kit/surface";
import { SubNav } from "@/components/site/sub-nav";

import {
	balanceHistoryHref,
	balanceHref,
	balanceRunsHref,
	balanceSuggestionsHref,
} from "./balance-links";
import { BalanceListSwitch } from "./balance-list-switch";

/** What the list is, for the text below the title. */
function about(list: BalanceListId): string {
	const { where } = BALANCE_LISTS[list];
	if (isTextList(list)) {
		return `What the subtitles say on the ${where}.`;
	}
	return isBanList(list)
		? `Weapons nobody can use on the ${where}. Players get the stock weapon instead.`
		: `What each weapon does on the ${where}.`;
}

/** The heading, list switch and tabs of a list's pages. */
export function BalancePage({
	children,
	list,
}: {
	children: ReactNode;
	list: BalanceListId;
}) {
	const { note } = BALANCE_LISTS[list];
	return (
		<StaffPage
			actions={<BalanceListSwitch list={list} />}
			description={`${about(list)} ${note ? `${note} ` : ""}A saved change is in game after the next map change.`}
			title="Weapon balance"
		>
			<SubNav
				items={[
					{
						exact: true,
						href: balanceHref(list),
						title: isTextList(list) ? "Subtitles" : "Weapons",
					},
					{ href: balanceSuggestionsHref(list), title: "Votes" },
					{ href: balanceHistoryHref(list), title: "Versions" },
					{ href: balanceRunsHref(list), title: "MvM runs" },
				]}
				label={`${listTitle(list)} pages`}
			/>
			{children}
		</StaffPage>
	);
}
