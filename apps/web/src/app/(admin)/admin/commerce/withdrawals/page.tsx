import { hasRole, type Role } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { WithdrawalSettingsForm } from "@/components/admin/commerce/withdrawal-settings-form";
import { AdminSettingsSearch } from "@/components/admin/search/admin-settings-search";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Withdrawals" };

/** What a player needs to withdraw metal, and the daily limit (admin+). */
export default async function WithdrawalSettingsPage() {
	const me = await getMe();
	if (!(me && hasRole(me.user.role as Role, "admin"))) {
		notFound();
	}
	return (
		<PageContainer>
			<PageHeader
				description="What a player needs before they can withdraw in the Bank. A linked Steam account, no ban or trade ban on Titan, no Steam trade ban and gems that were bought or earned by playing are always required."
				title="Withdrawals"
			/>
			<AdminSettingsSearch>
				<WithdrawalSettingsForm />
			</AdminSettingsSearch>
		</PageContainer>
	);
}
