"use client";

import type {
	ConsoleFeed,
	ConsoleFilter,
	ConsoleHistory,
	ConsoleServer,
	ConsoleServerList,
} from "@hype/contracts/server-console";
import {
	queryOptions,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import type { Route } from "next";

import { api, errorMessage } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

import { type FeedState, mergeFeed, NO_FEED } from "./feed";

const CONSOLE_API = "/api/servers/admin/console";
const LIST_POLL_MS = 15_000;
/** New lines are asked for this often while the page is in view. */
const FEED_POLL_MS = 2000;

const SERVERS_KEY = ["servers", "admin", "console", "servers"] as const;

export const consoleHref = (server: Pick<ConsoleServer, "label">) =>
	`/admin/servers/${server.label}/console` as Route;

/** Every server the viewer may follow, and what they may do there. */
export const consoleServersQuery = queryOptions({
	queryFn: () => api.get<ConsoleServerList>(`${CONSOLE_API}/servers`),
	queryKey: SERVERS_KEY,
	retry: false,
});

export const useConsoleServers = () =>
	useQuery({
		...consoleServersQuery,
		refetchInterval: livePoll(LIST_POLL_MS),
	});

/**
 * The console of these servers, kept up to date. Each read asks only for the
 * lines after the ones already here.
 */
export function useConsoleFeed(ids: readonly string[]) {
	const queryClient = useQueryClient();
	const queryKey = ["servers", "admin", "console", "lines", ids.join(",")];
	return useQuery({
		enabled: ids.length > 0,
		queryFn: async () => {
			const before = queryClient.getQueryData<FeedState>(queryKey) ?? NO_FEED;
			const { servers } = await api.get<ConsoleFeed>(`${CONSOLE_API}/lines`, {
				after: ids.map((id) => before.cursors[id] ?? "").join(","),
				servers: ids.join(","),
			});
			return mergeFeed(before, servers);
		},
		queryKey,
		refetchInterval: livePoll(FEED_POLL_MS),
		retry: false,
		// The lists are long, and `mergeFeed` keeps the old one when nothing is new.
		structuralSharing: false,
	});
}

export const readHistory = (
	server: string,
	before: number | null,
	{ kinds, q }: ConsoleFilter
) =>
	api.get<ConsoleHistory>(`${CONSOLE_API}/history`, {
		server,
		...(before === null ? {} : { before: String(before) }),
		...(kinds.length > 0 ? { kinds: kinds.join(",") } : {}),
		...(q ? { q } : {}),
	});

export function useSendCommand(onSent: () => void) {
	return useMutation({
		mutationFn: (input: {
			command: string;
			confirmed: boolean;
			serverId: string;
		}) => api.post<{ id: string }>(`${CONSOLE_API}/command`, input),
		onError: (error) =>
			toast.error(errorMessage(error, "The command was not sent")),
		onSuccess: onSent,
	});
}

/** Saves a setting of the console (`path` and body), then reads the list again. */
export function useSaveConsole<Body>(path: string, onSaved?: () => void) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: Body) =>
			api.put<{ ok: true }>(`${CONSOLE_API}${path}`, body),
		onError: (error) => toast.error(errorMessage(error, "Not saved")),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: SERVERS_KEY });
			toast.success("Saved");
			onSaved?.();
		},
	});
}
