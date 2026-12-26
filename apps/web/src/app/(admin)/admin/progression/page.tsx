import type { Metadata } from "next";

import { ProgressionAdminRoute } from "@/components/progression/progression-admin-route";
import { PASS_ADMIN_PAGES } from "@/config/admin-tab-pages";

export const metadata: Metadata = { title: PASS_ADMIN_PAGES.campaigns.title };

export default function Page() {
	return <ProgressionAdminRoute tab="campaigns" />;
}
