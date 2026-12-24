import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { GameApiPanel } from "@/components/servers/admin/game-api-panel";

export const metadata: Metadata = { title: "Game API · Servers admin" };

type Params = Record<string, string | string[] | undefined>;

/**
 * /admin/servers/game-api?server=<id>: `server` opens that server's sync card
 * (the link in the "Unusual spending" staff notification, #1902).
 */
export default async function Page({
	searchParams,
}: {
	searchParams: Promise<Params>;
}) {
	const { server } = await searchParams;
	return (
		<AdminShell
			description="Game API v1: per-server sync, trust tier, suspension and the event audit."
			minRole="admin"
			title="Game API"
		>
			<GameApiPanel
				initialServerId={typeof server === "string" && server ? server : null}
			/>
		</AdminShell>
	);
}
