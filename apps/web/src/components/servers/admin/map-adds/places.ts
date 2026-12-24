// Where a new map goes: the pools, server templates and servers staff ticked,
// and the servers that reaches. Pure, unit-tested.
import type { MapAddPlaces } from "@hype/contracts/staff-map-adds";
import type { PoolServer } from "@hype/contracts/staff-map-pools";

import { playedPoolId } from "../map-pools/pool-server-state";

export const NO_PLACES: MapAddPlaces = {
	poolIds: [],
	serverIds: [],
	templateIds: [],
};

/** The servers that get the map at once: ticked, or through a pool or template. */
export function reachedServers(
	{ poolIds, serverIds, templateIds }: MapAddPlaces,
	servers: readonly PoolServer[]
): PoolServer[] {
	const pools = new Set(poolIds);
	const picked = new Set(serverIds);
	const templates = new Set(templateIds);
	return servers.filter(
		(server) =>
			picked.has(server.id) ||
			templates.has(server.template?.id ?? "") ||
			pools.has(playedPoolId(server) ?? "")
	);
}

/** The picked rows by name: "Payload, Koth and 3 more". */
export function pickedNames(
	rows: readonly { id: string; name: string }[],
	ids: readonly string[],
	shown = 3
): string {
	const picked = new Set(ids);
	const names = rows.filter((row) => picked.has(row.id)).map((row) => row.name);
	const more = names.length - shown;
	return more > 0
		? `${names.slice(0, shown).join(", ")} and ${more} more`
		: names.join(", ");
}
