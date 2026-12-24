import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { ChallengeFactory } from "@/components/challenges/factory/challenge-factory";
import type { FactoryOptions } from "@/components/challenges/types";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";

export const metadata: Metadata = {
	description: "Create new campaigns, or manage existing ones.",
	title: "Campaigns",
};

const PATH = "/admin/campaigns";

export default async function CampaignsPage() {
	await requireAdminRole("mod", PATH);
	const options = await apiGetForPage<FactoryOptions>(
		"/api/challenges/factory",
		undefined,
		{ callbackURL: PATH }
	);
	return (
		<PageContainer>
			<PageHeader
				description="Make campaigns and their contracts for events."
				title="Campaigns"
			/>
			<ChallengeFactory initial={options} />
		</PageContainer>
	);
}
