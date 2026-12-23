import type { Metadata } from "next";

import { KeyPaymentsRoute } from "@/components/tradebot/admin/key-payments-route";
import { KEY_PAYMENT_PAGES } from "@/config/admin-tab-pages";

export const metadata: Metadata = { title: KEY_PAYMENT_PAGES.donations.title };

export default function Page() {
	return <KeyPaymentsRoute tab="donations" />;
}
