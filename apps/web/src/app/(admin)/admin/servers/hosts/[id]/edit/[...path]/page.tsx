import type { Metadata } from "next";

import { HostRoute } from "@/components/servers/admin/hosts/host-route";

export const metadata: Metadata = { title: "Server file · Server machines" };

/** One text file on a game server's machine. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string; path: string[] }>;
}) {
	const { id, path } = await params;
	return <HostRoute id={id} part="edit" steps={path} />;
}
