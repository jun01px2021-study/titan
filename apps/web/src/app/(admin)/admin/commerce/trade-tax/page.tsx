import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { TradeTaxForm } from "@/components/market/admin/trade-tax-form";

export const metadata: Metadata = { title: "Trade tax" };

/** /admin/commerce/trade-tax: the tax on player trades (admin+, #147). */
export default async function TradeTaxAdminPage() {
	await requireAdminRole("admin", "/admin/commerce/trade-tax");
	return (
		<StaffPage
			description="Taken from the credits and gems a player gets in a trade. Items are never taxed."
			title="Trade tax"
		>
			<TradeTaxForm />
		</StaffPage>
	);
}
