import {
	BALANCE_LISTS,
	type BalanceListId,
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
	const { label, note, where } = BALANCE_LISTS[list];
	return (
		<StaffPage
			actions={<BalanceListSwitch list={list} />}
			description={`What each weapon does on the ${where}. ${note ? `${note} ` : ""}A saved change is in game after the next map change.`}
			title={`${label} weapons`}
		>
			<SubNav
				items={[
					{ exact: true, href: balanceHref(list), title: "Weapons" },
					{ href: balanceSuggestionsHref(list), title: "Votes" },
					{ href: balanceHistoryHref(list), title: "Versions" },
				]}
				label={`${label} weapon pages`}
			/>
			{children}
		</StaffPage>
	);
}
