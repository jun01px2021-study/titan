"use client";

import type {
	HostBackupList,
	HostBackupStatus,
	HostConsole,
	HostFileContent,
	HostFileList,
	HostStatus,
	PowerState,
	ServerHostList,
} from "@hype/contracts/staff-server-hosts";
import { queryOptions, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

export const HOSTS_API = "/api/servers/admin/hosts";
export const hostApi = (id: string, path = "") => `${HOSTS_API}/${id}${path}`;

const HOSTS_KEY = ["servers", "admin", "hosts"] as const;
/** Power state and resource use move on their own: read them again often. */
const STATUS_POLL_MS = 15_000;
const CONSOLE_POLL_MS = 5000;
/** While something is under way on the machine. */
const BUSY_POLL_MS = 5000;
const MOVING_STATES = new Set<PowerState>([
	"installing",
	"starting",
	"stopping",
]);
const SETTLED_BACKUPS = new Set<HostBackupStatus>(["failed", "ready"]);

export const hostListQuery = queryOptions({
	queryFn: () => api.get<ServerHostList>(HOSTS_API),
	queryKey: [...HOSTS_KEY, "list"],
});

export const hostStatusQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<HostStatus>(hostApi(id)),
		queryKey: [...HOSTS_KEY, "status", id],
		refetchInterval: livePoll<HostStatus>((data) =>
			data?.state && MOVING_STATES.has(data.state)
				? BUSY_POLL_MS
				: STATUS_POLL_MS
		),
		retry: false,
	});

export const hostConsoleQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<HostConsole>(hostApi(id, "/console")),
		queryKey: [...HOSTS_KEY, "console", id],
		refetchInterval: livePoll(CONSOLE_POLL_MS),
		retry: false,
	});

export const hostFilesQuery = (id: string, path: string) =>
	queryOptions({
		queryFn: () => api.get<HostFileList>(hostApi(id, "/files"), { path }),
		queryKey: [...HOSTS_KEY, "files", id, path],
		retry: false,
	});

/** A file open in the editor: read once, and again only when staff ask. */
export const hostFileQuery = (id: string, path: string) =>
	queryOptions({
		gcTime: 0,
		queryFn: () =>
			api.get<HostFileContent>(hostApi(id, "/files/content"), { path }),
		queryKey: [...HOSTS_KEY, "file", id, path],
		refetchOnReconnect: false,
		refetchOnWindowFocus: false,
		retry: false,
		staleTime: Number.POSITIVE_INFINITY,
	});

export const hostBackupsQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<HostBackupList>(hostApi(id, "/backups")),
		queryKey: [...HOSTS_KEY, "backups", id],
		refetchInterval: livePoll<HostBackupList>((data) =>
			data?.items.some((backup) => !SETTLED_BACKUPS.has(backup.status))
				? BUSY_POLL_MS
				: false
		),
		retry: false,
	});

/** Read a server's answers again after a change: one part, or all of them. */
export function useRefreshHost(id: string) {
	const queryClient = useQueryClient();
	return (part?: "backups" | "console" | "files" | "status") =>
		queryClient.invalidateQueries({
			queryKey: part ? [...HOSTS_KEY, part, id] : HOSTS_KEY,
		});
}
