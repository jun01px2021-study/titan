import type { Metadata } from "next";

import { HuntsManager } from "@/components/admin/hunts/manager";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "The Hunt" };

/** The Hunt (#387): staff write one, pick its prize, start it and can cancel it. */
export default async function HuntsAdminPage() {
	await requireAdminRole("admin", "/admin/hunts");
	return (
		<StaffPage
			description="Nine cards on our game servers, one after the other. The first player who holds all nine wins the prize."
			title="The Hunt"
		>
			<HuntsManager />
		</StaffPage>
	);
}
