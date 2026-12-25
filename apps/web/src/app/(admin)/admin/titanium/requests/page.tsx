import { TITANIUM_REQUESTS_PATH } from "@hype/contracts/support-sections";
import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { RequestList } from "@/components/admin/requests/request-list";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Titanium requests" };

/** Requests for a Titanium item (mod+, #1629), no longer support tickets. */
export default async function TitaniumRequestsPage() {
	await requireAdminRole("mod", TITANIUM_REQUESTS_PATH);
	return (
		<StaffPage
			description="Players who asked for a Titanium item. Replies reach the player."
			title="Titanium requests"
		>
			<RequestList section="titanium" />
		</StaffPage>
	);
}
