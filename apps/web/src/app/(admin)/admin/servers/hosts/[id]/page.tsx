import type { Metadata } from "next";

import { HostRoute } from "@/components/servers/admin/hosts/host-route";

export const metadata: Metadata = { title: "Server machine · Server machines" };

/** One game server's machine: its status, power and console. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return <HostRoute id={id} part="console" />;
}
