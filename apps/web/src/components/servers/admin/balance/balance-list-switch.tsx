"use client";

import type { BalanceListId } from "@hype/contracts/balance/lists";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";

import { BalanceListSelect } from "@/components/balance/list-select";

import { balanceHref } from "./balance-links";

/** The same page of another weapon list. */
export function BalanceListSwitch({ list }: { list: BalanceListId }) {
	const router = useRouter();
	const pathname = usePathname();
	return (
		<BalanceListSelect
			list={list}
			onPick={(next) =>
				router.push(
					pathname.replace(balanceHref(list), balanceHref(next)) as Route
				)
			}
		/>
	);
}
