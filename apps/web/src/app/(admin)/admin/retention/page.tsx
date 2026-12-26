import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { PlayerReturnManager } from "@/components/admin/player-return/manager";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Retention" };

/**
 * /admin/retention?days&server&mode&map&launcher&players: whether players get
 * in, stay and come back (titantf/titan#2091, admin+). The API is
 * apps/server/src/routes/admin/player-return.ts.
 */
export default async function RetentionAdminPage() {
	await requireAdminRole("admin", "/admin/retention");
	return (
		<StaffPage
			description="Whether players get in, stay and come back. Counted every night for the days that are over. Days are UTC."
			title="Retention"
		>
			<PlayerReturnManager />
		</StaffPage>
	);
}
