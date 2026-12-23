import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { TradeBanList } from "@/components/admin/trade-bans/trade-ban-list";

export const metadata: Metadata = { title: "Trade bans" };

/** Players who may play but not trade, and the appeals to answer (mod+). */
export default async function TradeBansPage() {
	await requireAdminRole("mod", "/admin/trade-bans");
	return (
		<StaffPage
			description="These players can play and chat, but not trade. Whoever gave a trade ban, or an admin, can lift it and answer its appeal."
			title="Trade bans"
		>
			<TradeBanList />
		</StaffPage>
	);
}
