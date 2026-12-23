import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { playerTabPath } from "@/config/player-pages";

import AdminUserPage from "../page";

export const metadata: Metadata = { title: "Staff · Player" };

/** The Staff tab of a player's staff page: the same page, opened here. */
export default async function AdminUserStaffPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	// Signing in comes back to this tab.
	await requireAdminRole("mod", playerTabPath(id, "staff"));
	return <AdminUserPage params={params} />;
}
