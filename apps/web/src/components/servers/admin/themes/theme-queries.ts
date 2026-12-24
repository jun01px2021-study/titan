"use client";

import type {
	ServerThemeList,
	ServerThemeState,
	ThemeWhere,
} from "@hype/contracts/staff-server-themes";
import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import type { Route } from "next";

import { api, errorMessage } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

export const THEMES_API = "/api/servers/admin/themes";
export const THEMES_HREF = "/admin/servers/themes" satisfies Route;
export const themesHref = (id: string) => `${THEMES_HREF}/${id}` as Route;

const THEMES_KEY = ["servers", "admin", "themes"] as const;
/** While the server has not answered a choice yet. */
const ANSWER_POLL_MS = 2000;

/** Read again only while a choice waits for the server's answer. */
const answerPoll = (data: ServerThemeState | undefined) =>
	data?.asked?.waiting ? ANSWER_POLL_MS : false;

export const themeServersQuery = queryOptions({
	queryFn: () => api.get<ServerThemeList>(THEMES_API),
	queryKey: [...THEMES_KEY, "list"],
});

export const serverThemeQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<ServerThemeState>(`${THEMES_API}/${id}`),
		queryKey: [...THEMES_KEY, "server", id],
		refetchInterval: livePoll<ServerThemeState>(answerPoll),
		retry: false,
	});

export interface ThemeChoice {
	/** The map staff were looking at. */
	map: string;
	theme: string;
	where: ThemeWhere;
}

/** Send a choice to the server; its answer shows on the page when it comes. */
export function useChooseTheme(id: string) {
	const queryClient = useQueryClient();
	const reread = (queryKey: readonly unknown[]) =>
		queryClient.invalidateQueries({ queryKey }).catch(() => undefined);
	return useMutation({
		mutationFn: (choice: ThemeChoice) =>
			api.post<ServerThemeState>(`${THEMES_API}/${id}`, choice),
		onError: (error) => {
			toast.error(errorMessage(error, "Could not send the theme"));
			// The map may have changed: show the one that runs now.
			return reread(serverThemeQuery(id).queryKey);
		},
		onSuccess: (next) => {
			queryClient.setQueryData(serverThemeQuery(id).queryKey, next);
			toast.success("Sent to the server");
			return reread(themeServersQuery.queryKey);
		},
	});
}
