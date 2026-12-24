import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { FilesPage } from "@/components/servers/admin/one-server/files-page";

export const metadata: Metadata = { title: "Files · Servers admin" };

/** The files one server has besides its plugins. Mods and up, read only. */
export default async function Page({
	params,
}: {
	params: Promise<{ server: string }>;
}) {
	const { server } = await params;
	await requireAdminRole("mod", `/admin/servers/${server}/files`);
	if (!isObjectId(server)) {
		notFound();
	}
	return <FilesPage id={server} />;
}
