"use client";

import type {
	ResolvedConfig,
	ServerConfig,
	ServerConfigList,
	ServerConfigVersionList,
} from "@hype/contracts/staff-server-configs";
import {
	type QueryClient,
	queryOptions,
	useQueryClient,
} from "@tanstack/react-query";

import { api } from "@/lib/api-client";

export const CONFIGS_API = "/api/servers/admin/configs";

const CONFIGS_KEY = ["servers", "admin", "configs"] as const;

/** The config of all servers, every game mode and every server's own. */
export const configListQuery = queryOptions({
	queryFn: () => api.get<ServerConfigList>(CONFIGS_API),
	queryKey: [...CONFIGS_KEY, "list"],
});

export const configQuery = (key: string) =>
	queryOptions({
		queryFn: () => api.get<ServerConfig>(`${CONFIGS_API}/${key}`),
		queryKey: [...CONFIGS_KEY, "config", key],
	});

export const configVersionsQuery = (key: string) =>
	queryOptions({
		queryFn: () =>
			api.get<ServerConfigVersionList>(`${CONFIGS_API}/${key}/versions`),
		queryKey: [...CONFIGS_KEY, "versions", key],
	});

/** What one server runs on one map, worked out from every level. */
export const configResultQuery = (server: string, map: string) =>
	queryOptions({
		queryFn: () =>
			api.get<ResolvedConfig>(
				`${CONFIGS_API}/result?${new URLSearchParams({ map, server })}`
			),
		queryKey: [...CONFIGS_KEY, "result", server, map],
	});

async function keepConfig(queryClient: QueryClient, config: ServerConfig) {
	queryClient.setQueryData(configQuery(config.key).queryKey, config);
	await Promise.all([
		queryClient.invalidateQueries({ queryKey: configListQuery.queryKey }),
		queryClient.invalidateQueries({
			queryKey: configVersionsQuery(config.key).queryKey,
		}),
		queryClient.invalidateQueries({ queryKey: [...CONFIGS_KEY, "result"] }),
	]);
}

/** Put a saved config in the cache and refresh what is derived from it. */
export function useKeepConfig(): (config: ServerConfig) => Promise<void> {
	const queryClient = useQueryClient();
	return (config) => keepConfig(queryClient, config);
}
