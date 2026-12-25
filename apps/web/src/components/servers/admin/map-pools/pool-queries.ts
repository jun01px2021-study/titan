"use client";

import type {
	MapPool,
	MapPoolCatalog,
	MapPoolList,
	MapPoolUsageList,
	MapPoolVersionList,
} from "@hype/contracts/staff-map-pools";
import {
	type QueryClient,
	queryOptions,
	useQueryClient,
} from "@tanstack/react-query";
import type { Route } from "next";

import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

export const POOLS_API = "/api/servers/admin/map-pools";
export const POOLS_HREF = "/admin/servers/map-pools" satisfies Route;
export const poolHref = (id: string) => `${POOLS_HREF}/${id}` as Route;

const POOLS_KEY = ["servers", "admin", "map-pools"] as const;
/** The servers' "read" times move on their own; nobody presses refresh. */
const READ_POLL_MS = 60_000;

/** Every pool, and the pool each server plays. */
export const poolListQuery = queryOptions({
	queryFn: () => api.get<MapPoolList>(POOLS_API),
	queryKey: [...POOLS_KEY, "list"],
	refetchInterval: livePoll(READ_POLL_MS),
});

/** The map library and the known missions: the same for every pool. */
export const poolCatalogQuery = queryOptions({
	queryFn: () => api.get<MapPoolCatalog>(`${POOLS_API}/catalog`),
	queryKey: [...POOLS_KEY, "catalog"],
	staleTime: 5 * 60_000,
});

/** The maps of every pool, and how many servers play it. */
export const poolUsageQuery = queryOptions({
	queryFn: () => api.get<MapPoolUsageList>(`${POOLS_API}/usage`),
	queryKey: [...POOLS_KEY, "usage"],
	staleTime: 0,
});

export const poolQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<MapPool>(`${POOLS_API}/${id}`),
		queryKey: [...POOLS_KEY, "pool", id],
	});

export const poolVersionsQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<MapPoolVersionList>(`${POOLS_API}/${id}/versions`),
		queryKey: [...POOLS_KEY, "versions", id],
	});

/** Where the changes of the servers of a pool or template are read. */
export const SERVER_CHANGES_KEY = [
	"servers",
	"admin",
	"server-changes",
] as const;

async function keepPool(queryClient: QueryClient, pool: MapPool) {
	queryClient.setQueryData(poolQuery(pool.id).queryKey, pool);
	await Promise.all([
		queryClient.invalidateQueries({ queryKey: poolListQuery.queryKey }),
		queryClient.invalidateQueries({
			queryKey: poolVersionsQuery(pool.id).queryKey,
		}),
		queryClient.invalidateQueries({ queryKey: SERVER_CHANGES_KEY }),
	]);
}

/** Put a saved pool in the cache and refresh what is derived from it. */
export function useKeepPool(): (pool: MapPool) => Promise<void> {
	const queryClient = useQueryClient();
	return (pool) => keepPool(queryClient, pool);
}
