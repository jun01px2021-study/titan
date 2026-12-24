import {
	type MapPoolList,
	type MapPoolSummary,
	POOL_READ_MINUTES,
	type PoolServer,
} from "@hype/contracts/staff-map-pools";

import type { Tone } from "@/components/admin/kit/status-pill";

/**
 * The pool a server plays: the pool of its server template wins over the one
 * staff gave the server itself (titantf/titan#690).
 */
export const playedPoolId = (
	server: Pick<PoolServer, "poolId" | "template">
): string | null => server.template?.poolId ?? server.poolId;

export type PlayedPool = MapPoolSummary & { servers: number };

/** Every pool with how many servers play it, through their template or not. */
export function playedPools({
	items,
	servers,
}: Pick<MapPoolList, "items" | "servers">): PlayedPool[] {
	const playing = new Map<string, number>();
	for (const server of servers) {
		const id = playedPoolId(server);
		if (id) {
			playing.set(id, (playing.get(id) ?? 0) + 1);
		}
	}
	return items.map((pool) => ({ ...pool, servers: playing.get(pool.id) ?? 0 }));
}

/** Its server template sets the pool: no pool can be given to it here. */
export const poolFromTemplate = (server: Pick<PoolServer, "template">) =>
	Boolean(server.template?.poolId);

/** Where a server stands with the pool it plays, as a pill. */
export function serverState(
	server: PoolServer,
	pool: Pick<MapPoolSummary, "id" | "revision"> | undefined
): { label: string; tone: Tone } {
	if (!pool || playedPoolId(server) !== pool.id) {
		return {
			label: server.template?.poolId
				? `From template ${server.template.name}`
				: "Own rotation file",
			tone: "neutral",
		};
	}
	if (server.readRevision === null) {
		return { label: "Not read yet", tone: "wait" };
	}
	if (server.readRevision < pool.revision) {
		return {
			label: `Has version ${server.readRevision} of ${pool.revision}`,
			tone: "wait",
		};
	}
	return { label: "Up to date", tone: "good" };
}

/** What a save of the server list does, for the confirmation. */
export function assignText(on: number, off: number): string {
	const parts = [
		on > 0
			? `${on === 1 ? "1 server starts" : `${on} servers start`} to use this pool.`
			: "",
		off > 0
			? `${off === 1 ? "1 server goes" : `${off} servers go`} back to ${off === 1 ? "its" : "their"} own rotation file.`
			: "",
		`A running server reads the change within ${POOL_READ_MINUTES} minutes. The map being played is not cut short.`,
	];
	return parts.filter(Boolean).join(" ");
}
