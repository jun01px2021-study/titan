import type { Metadata } from "next";

import { AddBanAppealButton } from "@/components/admin/ban-appeals/ban-appeal-editor";
import { BanAppealList } from "@/components/admin/ban-appeals/ban-appeal-list";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Ban appeals" };

/**
 * Ban appeals (mod+, #1629): who asks to be let back in, about which ban, and
 * where the appeal stands. They are no longer support tickets.
 */
export default async function BanAppealsPage() {
	await requireAdminRole("mod", "/admin/ban-appeals");
	return (
		<StaffPage
			actions={<AddBanAppealButton />}
			description="Banned players asking to be let back in, with their ban and how each appeal ended."
			title="Ban appeals"
		>
			<BanAppealList />
		</StaffPage>
	);
}
