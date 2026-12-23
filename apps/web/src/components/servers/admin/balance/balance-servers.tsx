"use client";

import type { BalanceServer } from "@hype/contracts/balance/lists";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { RelativeTime } from "@/components/site/relative-time";

const versionName = (version: number) =>
	version === 0 ? "Config file" : `Version ${version}`;

/** Which version each server has in use. */
export function BalanceServers({
	servers,
	version,
}: {
	servers: readonly BalanceServer[];
	version: number;
}) {
	return (
		<Panel aria-label="Servers">
			<PanelTitle
				hint={
					servers.length === 0
						? "A server shows up here after its first map with this list."
						: "A server asks for the newest version at every map start."
				}
				title={
					version === 0
						? "Live: the config file, nobody has changed it"
						: `Live: version ${version}`
				}
			/>
			{servers.length > 0 ? (
				<ul className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
					{servers.map((server) => (
						<li
							className="flex min-w-0 items-center justify-between gap-3"
							key={server.id}
						>
							<span className="min-w-0">
								<span className="block truncate font-medium">
									{server.hostname}
								</span>
								<span className="text-muted-foreground text-xs">
									Loaded <RelativeTime date={server.loadedAt} />
								</span>
							</span>
							<StatusPill
								dot
								tone={server.version === version ? "good" : "wait"}
							>
								{versionName(server.version)}
							</StatusPill>
						</li>
					))}
				</ul>
			) : null}
		</Panel>
	);
}
