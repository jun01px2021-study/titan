import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { TitaniumForm } from "@/components/inventory/titanium-form";
import { PageContainer, PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Give Titanium items" };

/** external/admin/titanium.php + titanium.php (mod and above). */
export default async function TitaniumPage() {
	const me = await requireAdminRole("admin", "/admin/titanium");
	return (
		<PageContainer>
			<PageHeader
				description="Give a player the Titanium version of an item, for an event or giveaway."
				title="Give Titanium items"
			/>
			<TitaniumForm
				me={{
					name: me.profile?.name ?? me.user.name,
					steamId: me.user.steamId ?? me.profile?.steamId ?? "",
				}}
			/>
		</PageContainer>
	);
}
