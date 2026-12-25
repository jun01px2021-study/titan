import { SERVER_ORDERS_PATH } from "@hype/contracts/support-sections";
import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { RequestList } from "@/components/admin/requests/request-list";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Server orders" };

/** Orders of servers (mod+, #1629), no longer support tickets. */
export default async function ServerOrdersPage() {
	await requireAdminRole("mod", SERVER_ORDERS_PATH);
	return (
		<StaffPage
			description="Players who ordered a server. Replies reach the player."
			title="Server orders"
		>
			<RequestList section="orders" />
		</StaffPage>
	);
}
