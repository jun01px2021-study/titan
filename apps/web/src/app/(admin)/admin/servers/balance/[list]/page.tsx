import { hasRole } from "@hype/auth/role-rank";
import { isBalanceList } from "@hype/contracts/balance/lists";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireAdminRole } from "@/components/admin/require-role";
import { BalanceBase } from "@/components/balance/balance-base";
import { BalancePage } from "@/components/servers/admin/balance/balance-page";
import { BalanceView } from "@/components/servers/admin/balance/balance-view";

export const metadata: Metadata = { title: "Weapon balance · Servers admin" };

/** The weapons or subtitles of a list. Mods see it; admins and up change it, like the API. */
export default async function Page({
	params,
}: {
	params: Promise<{ list: string }>;
}) {
	const { list } = await params;
	const me = await requireAdminRole("mod", `/admin/servers/balance/${list}`);
	if (!isBalanceList(list)) {
		notFound();
	}
	return (
		<BalancePage list={list}>
			<BalanceBase list={list}>
				<BalanceView
					canEdit={hasRole(me.user.role, "admin")}
					key={list}
					list={list}
				/>
			</BalanceBase>
		</BalancePage>
	);
}
