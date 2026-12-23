import type { Metadata } from "next";

import { MapsAdminRoute } from "@/components/servers/admin/maps-route";
import { MAP_ADMIN_PAGES } from "@/config/admin-tab-pages";

export const metadata: Metadata = { title: MAP_ADMIN_PAGES.requests.title };

export default function Page() {
	return <MapsAdminRoute />;
}
