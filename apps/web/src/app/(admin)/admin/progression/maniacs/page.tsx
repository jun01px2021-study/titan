import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { ManiacAdmin } from "@/components/titles/admin-maniacs";

export const metadata: Metadata = { title: "Maniac titles" };

export default async function AdminManiacsPage() {
	await requireAdminRole("admin", "/admin/progression/maniacs");
	return (
		<StaffPage
			description="Titles for the players with the most active time in each game mode, as each class and overall. They can carry a Discord role."
			title="Maniac titles"
		>
			<ManiacAdmin />
		</StaffPage>
	);
}
