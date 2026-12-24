import { hasRole } from "@hype/auth/role-rank";

import { requireAdminRole } from "@/components/admin/require-role";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import {
	SUPPLY_ADMIN_PAGES,
	type SupplyAdminTab,
} from "@/config/admin-tab-pages";

import { SupplyAdmin } from "./supply-admin";

/** Supply Store staff tools (admin+; offers of value items are root only), on one of their tabs. */
export async function SupplyAdminRoute({ tab }: { tab: SupplyAdminTab }) {
	const me = await requireAdminRole("admin", SUPPLY_ADMIN_PAGES[tab].path);
	return (
		<PageContainer>
			<PageHeader
				description="Offers Titan sells, orders to deliver and the daily drop."
				title="Supply Store"
			/>
			<SupplyAdmin isRoot={hasRole(me.user.role, "root")} />
		</PageContainer>
	);
}
