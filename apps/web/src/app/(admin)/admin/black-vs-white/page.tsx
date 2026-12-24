import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { TugAdminView } from "@/components/admin/tug-of-war/tug-admin";

export const metadata: Metadata = { title: "Black vs White" };

export default async function AdminBlackVsWhitePage() {
	await requireAdminRole("admin", "/admin/black-vs-white");
	return (
		<StaffPage
			description="A tug of war scored by XP. It runs only when you start one."
			title="Black vs White"
		>
			<TugAdminView />
		</StaffPage>
	);
}
