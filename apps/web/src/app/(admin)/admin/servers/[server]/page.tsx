import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { ServerPage } from "@/components/servers/admin/one-server/server-page";

export const metadata: Metadata = { title: "Game server · Servers admin" };

/** One game server: its template and what it runs on a map. */
export default async function Page({
	params,
}: {
	params: Promise<{ server: string }>;
}) {
	const { server } = await params;
	await requireAdminRole("mod", `/admin/servers/${server}`);
	if (!isObjectId(server)) {
		notFound();
	}
	return <ServerPage id={server} />;
}
