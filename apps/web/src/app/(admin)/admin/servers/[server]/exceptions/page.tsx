import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { ExceptionsPage } from "@/components/servers/admin/one-server/exceptions-page";

export const metadata: Metadata = { title: "Exceptions · Servers admin" };

/** What one server does differently. Mods look; admins and up edit. */
export default async function Page({
	params,
}: {
	params: Promise<{ server: string }>;
}) {
	const { server } = await params;
	const me = await requireAdminRole(
		"mod",
		`/admin/servers/${server}/exceptions`
	);
	if (!isObjectId(server)) {
		notFound();
	}
	return (
		<ExceptionsPage canEdit={hasRole(me.user.role, "admin")} id={server} />
	);
}
