import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { PluginPage } from "@/components/servers/admin/plugins/plugin-page";

export const metadata: Metadata = { title: "Server plugins · Servers admin" };

/** One game server's plugins, as it reported them, and what has one off. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	await requireAdminRole("mod", `/admin/servers/plugins/${id}`);
	if (!isObjectId(id)) {
		notFound();
	}
	return <PluginPage id={id} />;
}
