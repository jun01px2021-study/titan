"use client";

import type { ServerFileList } from "@hype/contracts/staff-server-files";
import type {
	PluginServerList,
	ServerPluginList,
} from "@hype/contracts/staff-server-plugins";
import { queryOptions } from "@tanstack/react-query";
import type { Route } from "next";

import { api } from "@/lib/api-client";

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

/** The gamedata, phrases, configs and other files of one server. */
export const serverFilesQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<ServerFileList>(`${PLUGINS_API}/${id}/files`),
		queryKey: [...PLUGINS_KEY, "files", id],
		retry: false,
	});
