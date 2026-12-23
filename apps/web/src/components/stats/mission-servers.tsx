import type { ServerRotations } from "@hype/contracts/server-rotation";

import {
	serversOnMap,
	serversRotating,
} from "@/components/map-db/detail/view-model";
import { ServerTable } from "@/components/servers/server-browser";
import type { BrowserResponse } from "@/components/servers/types";
import { apiGet } from "@/lib/api";

import { MissionHeading } from "./mission-heading";

/**
 * Where a mission can be played: the servers on its map now, then those with
 * the map in their rotation. Nothing when no server has it.
 */
export async function MissionServers({ map }: { map: string }) {
	const [browser, rotations] = await Promise.all([
		apiGet<BrowserResponse>("/api/servers").catch(() => null),
		apiGet<ServerRotations>("/api/servers/rotations").catch(() => null),
	]);
	const all = browser?.servers ?? [];
	const servers = [
		...new Set([
			...serversOnMap(all, map),
			...serversRotating(all, rotations?.servers ?? [], map),
		]),
	];
	if (servers.length === 0) {
		return null;
	}
	return (
		<section aria-labelledby="mission-servers">
			<MissionHeading id="mission-servers">Play it on</MissionHeading>
			<div className="overflow-x-auto rounded-lg bg-card">
				<ServerTable servers={servers} />
			</div>
		</section>
	);
}
