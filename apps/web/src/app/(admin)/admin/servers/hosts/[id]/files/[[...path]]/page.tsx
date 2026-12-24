import type { Metadata } from "next";

import { HostRoute } from "@/components/servers/admin/hosts/host-route";

export const metadata: Metadata = { title: "Server files · Server machines" };

/** A folder on a game server's machine; no path is its top folder. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string; path?: string[] }>;
}) {
	const { id, path } = await params;
	return <HostRoute id={id} part="files" steps={path} />;
}
