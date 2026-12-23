import { requireAdminRole } from "@/components/admin/require-role";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import {
	KEY_PAYMENT_PAGES,
	type KeyPaymentTab,
} from "@/config/admin-tab-pages";

import { AdminKeyPayments } from "./admin-key-payments";

/** Titan+ paid with TF2 keys through the trade bot (admin+), on one of its tabs. */
export async function KeyPaymentsRoute({ tab }: { tab: KeyPaymentTab }) {
	await requireAdminRole("admin", KEY_PAYMENT_PAGES[tab].path);
	return (
		<PageContainer className="max-w-7xl">
			<PageHeader
				description="Trade bot orders (TF2 keys → Titan+) and the ledger of received keys."
				title="Key payments"
			/>
			<AdminKeyPayments />
		</PageContainer>
	);
}
