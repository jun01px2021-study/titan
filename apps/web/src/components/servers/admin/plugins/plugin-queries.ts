"use client";

import type {
	PluginServerList,
	ServerPluginList,
} from "@hype/contracts/staff-server-plugins";
import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import type { Route } from "next";

import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

export const PLUGINS_API = "/api/servers/admin/plugins";
export const PLUGINS_HREF = "/admin/servers/plugins" satisfies Route;
export const pluginsHref = (id: string) => `${PLUGINS_HREF}/${id}` as Route;

const PLUGINS_KEY = ["servers", "admin", "plugins"] as const;

export const pluginServersQuery = queryOptions({
	queryFn: () => api.get<PluginServerList>(PLUGINS_API),
	queryKey: [...PLUGINS_KEY, "list"],
});

export const serverPluginsQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<ServerPluginList>(`${PLUGINS_API}/${id}`),
		queryKey: [...PLUGINS_KEY, "server", id],
		retry: false,
	});

/**
 * Switch one plugin of a server on or off. The answer is the server's new
 * plugin list; the game server picks the change up at its next map change.
 */
export function useSwitchPlugin(id: string) {
	const queryClient = useQueryClient();
	const send = (file: string, on: boolean) =>
		api.post<ServerPluginList>(`${PLUGINS_API}/${id}/switch`, { file, on });
	const keep = (next: ServerPluginList) => {
		queryClient.setQueryData(serverPluginsQuery(id).queryKey, next);
		queryClient
			.invalidateQueries({ queryKey: pluginServersQuery.queryKey })
			.catch(() => undefined);
	};
	const takeBack = async (file: string, on: boolean) => {
		try {
			keep(await send(file, on));
			toast.success(`${file} stays ${on ? "on" : "off"}`);
		} catch (error) {
			toast.error(errorMessage(error, "Could not switch the plugin back"));
		}
	};
	return useMutation({
		mutationFn: ({ file, on }: { file: string; on: boolean }) => send(file, on),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not switch the plugin")),
		onSuccess: (next, { file, on }) => {
			keep(next);
			toast.success(
				`${file} goes ${on ? "on" : "off"} at the next map change`,
				{ action: { label: "Undo", onClick: () => takeBack(file, !on) } }
			);
		},
	});
}
