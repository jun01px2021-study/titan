import type { Metadata } from "next";

import { SupplyAdminRoute } from "@/components/supply/admin/supply-admin-route";
import { SUPPLY_ADMIN_PAGES } from "@/config/admin-tab-pages";

export const metadata: Metadata = { title: SUPPLY_ADMIN_PAGES.orders.title };

export default function Page() {
	return <SupplyAdminRoute tab="orders" />;
}
