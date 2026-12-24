import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { GameApiPanel } from "@/components/servers/admin/game-api-panel";

export const metadata: Metadata = { title: "Server connections" };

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
			description="How each server talks to the site, how far it is trusted, and blocking one."
			minRole="admin"
			title="Server connections"
		>
			<GameApiPanel
				initialServerId={typeof server === "string" && server ? server : null}
			/>
		</AdminShell>
	);
}
