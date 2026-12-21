import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { requireAdminRole } from "@/components/admin/require-role";
import { ChallengeFactory } from "@/components/challenges/factory/challenge-factory";
import type { FactoryOptions } from "@/components/challenges/types";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";
import { getFeatureFlags } from "@/lib/feature-flags";

export const metadata: Metadata = {
	description: "Create new campaigns, or manage existing ones.",
	title: "Campaign Factory",
};

const PATH = "/admin/challenges";

export default async function ChallengeFactoryPage() {
	await requireAdminRole("mod", PATH);
	// While the `challenges` flag is off the factory is hidden from the
	// console; Feature flags is where it is switched back on.
	if (!(await getFeatureFlags()).challenges) {
		redirect("/admin/flags");
	}
	const options = await apiGetForPage<FactoryOptions>(
		"/api/challenges/factory",
		undefined,
		{ callbackURL: PATH }
	);
	return (
		<PageContainer className="max-w-7xl">
			<PageHeader
				description="Create campaigns and their contracts for events."
				title="Campaign Factory"
			/>
			<ChallengeFactory initial={options} />
		</PageContainer>
	);
}
