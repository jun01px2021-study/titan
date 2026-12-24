import type { Metadata } from "next";

import { HostRoute } from "@/components/servers/admin/hosts/host-route";

export const metadata: Metadata = { title: "Server backups · Server machines" };

/** The backups of a game server's files. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return <HostRoute id={id} part="backups" />;
}
