"use client";

import {
	BALANCE_LIST_IDS,
	type BalanceListId,
	listTitle,
} from "@hype/contracts/balance/lists";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { votesHref } from "@/components/balance/suggestions/vote-links";
import { SectionVisit, useNewIds } from "@/components/site/section-visit";

/** The votes clear their counter (#1869); one vote or a weapon does not. */
export function WeaponVotesVisit({ children }: { children: ReactNode }) {
	const votes = usePathname() === "/workshop/balance";
	return (
		<SectionVisit section={votes ? "weapon-votes" : null}>
			{children}
		</SectionVisit>
	);
}

/** Where the other new votes are: the page shows one list at a time. */
export function NewWeaponVotes({ list }: { list: BalanceListId }) {
	const ids = [...useNewIds()];
	const others = BALANCE_LIST_IDS.flatMap((id) => {
		const count = ids.filter((one) => one.startsWith(`${id}:`)).length;
		return id !== list && count > 0 ? [{ count, id }] : [];
	});
	if (others.length === 0) {
		return null;
	}
	return (
		<p className="mb-4 flex flex-wrap gap-x-3 gap-y-1 text-sm">
			<span className="font-semibold">New votes in other lists:</span>
			{others.map(({ count, id }) => (
				<Link className="underline" href={votesHref(id)} key={id}>
					{listTitle(id)} ({count})
				</Link>
			))}
		</p>
	);
}
