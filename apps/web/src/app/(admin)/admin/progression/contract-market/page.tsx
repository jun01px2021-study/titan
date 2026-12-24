// The contracts on offer to players: tasks, ranks and restocking (#1956).
import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import type { AdminOverview } from "@/components/progression/admin-shared";
import { ContractMarketAdmin } from "@/components/progression/contract-market-admin";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";

export const metadata: Metadata = { title: "Contract market" };

export default async function ContractMarketPage() {
	await requireAdminRole("admin", "/admin/progression/contract-market");
	const data = await apiGetForPage<AdminOverview>(
		"/api/progression/admin/overview",
		undefined,
		{ callbackURL: "/admin/progression/contract-market" }
	);
	return (
		<PageContainer>
			<PageHeader
				description="Contracts on offer, their tasks and ranks, and restocking."
				title="Contract market"
			/>
			<ContractMarketAdmin data={data} />
		</PageContainer>
	);
}
