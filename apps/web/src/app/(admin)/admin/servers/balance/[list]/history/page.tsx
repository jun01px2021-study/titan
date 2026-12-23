import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireAdminRole } from "@/components/admin/require-role";
import { BalanceHistory } from "@/components/servers/admin/balance/balance-history";
import {
	BalancePage,
	isBalanceList,
} from "@/components/servers/admin/balance/balance-page";

export const metadata: Metadata = { title: "Weapon versions · Servers admin" };

/** The versions of a list. Mods see it; admins and up change it, like the API. */
export default async function Page({
	params,
}: {
	params: Promise<{ list: string }>;
}) {
	const { list } = await params;
	const me = await requireAdminRole(
		"mod",
		`/admin/servers/balance/${list}/history`
	);
	if (!isBalanceList(list)) {
		notFound();
	}
	return (
		<BalancePage list={list}>
			<BalanceHistory canEdit={hasRole(me.user.role, "admin")} list={list} />
		</BalancePage>
	);
}
