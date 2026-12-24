import { isBalanceList } from "@hype/contracts/balance/lists";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireAdminRole } from "@/components/admin/require-role";
import { BalancePage } from "@/components/servers/admin/balance/balance-page";
import { BalanceResultsView } from "@/components/servers/admin/balance/balance-results";

export const metadata: Metadata = { title: "MvM runs · Weapon balance" };

/** How MvM runs went on each version of a list, for mods and up. */
export default async function Page({
	params,
}: {
	params: Promise<{ list: string }>;
}) {
	const { list } = await params;
	await requireAdminRole("mod", `/admin/servers/balance/${list}/runs`);
	if (!isBalanceList(list)) {
		notFound();
	}
	return (
		<BalancePage list={list}>
			<BalanceResultsView key={list} list={list} />
		</BalancePage>
	);
}
