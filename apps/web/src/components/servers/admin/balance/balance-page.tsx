import {
	BALANCE_LISTS,
	type BalanceListId,
	isBanList,
	listTitle,
} from "@hype/contracts/balance/lists";
import type { ReactNode } from "react";

import { StaffPage } from "@/components/admin/kit/surface";
import { SubNav } from "@/components/site/sub-nav";

import {
	balanceHistoryHref,
	balanceHref,
	balanceSuggestionsHref,
} from "./balance-links";
import { BalanceListSwitch } from "./balance-list-switch";

/** The title and tabs of a weapon list's pages. */
export function BalancePage({
	children,
	list,
}: {
	children: ReactNode;
	list: BalanceListId;
}) {
	const { note, where } = BALANCE_LISTS[list];
	const what = isBanList(list)
		? `Weapons nobody can use on the ${where}. Players get the stock weapon instead.`
		: `What each weapon does on the ${where}.`;
	return (
		<StaffPage
			actions={<BalanceListSwitch list={list} />}
			description={`${what} ${note ? `${note} ` : ""}A saved change is in game after the next map change.`}
			title={listTitle(list)}
		>
			<SubNav
				items={[
					{ exact: true, href: balanceHref(list), title: "Weapons" },
					{ href: balanceSuggestionsHref(list), title: "Votes" },
					{ href: balanceHistoryHref(list), title: "Versions" },
				]}
				label={`${listTitle(list)} pages`}
			/>
			{children}
		</StaffPage>
	);
}
