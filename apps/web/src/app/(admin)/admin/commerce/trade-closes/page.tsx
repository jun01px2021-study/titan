import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminAccess } from "@/components/admin/require-role";
import { TradeCloses } from "@/components/market/admin/trade-closes";

export const metadata: Metadata = { title: "Outpost sales" };

/** /admin/commerce/trade-closes?weeks: how Outpost posts closed. */
export default async function TradeClosesAdminPage() {
	await requireAdminAccess("tradeCloses", "/admin/commerce/trade-closes");
	return (
		<StaffPage
			description="Where players say their posts sold. Weeks start on Monday, UTC."
			title="Outpost sales"
		>
			<TradeCloses />
		</StaffPage>
	);
}
