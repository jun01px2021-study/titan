import { hasRole } from "@hype/auth/role-rank";
import { Button } from "@hype/ui/components/button";
import type { Metadata } from "next";
import Link from "next/link";

import { requireAdminRole } from "@/components/admin/require-role";
import { AdminConsole } from "@/components/commerce/admin-console/admin-console";
import { PageContainer, PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Gifts, codes and deals" };

/** edit.php: Titan Plus grants, gems / credits, promo codes, stock (admin+, grants root). */
export default async function CommerceAdminPage() {
	const me = await requireAdminRole("admin", "/admin/commerce");
	return (
		<PageContainer>
			<PageHeader
				actions={
					<Button
						nativeButton={false}
						render={<Link href="/admin/commerce/orders" />}
					>
						Shop orders
					</Button>
				}
				description="Give Titan+ or gems, make codes, and set deals and stock."
				title="Gifts, codes and deals"
			/>
			<AdminConsole isRoot={hasRole(me.user.role, "root")} />
		</PageContainer>
	);
}
