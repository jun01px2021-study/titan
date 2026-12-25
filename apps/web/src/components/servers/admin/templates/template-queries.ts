"use client";

import type {
	ServerTemplate,
	ServerTemplateList,
	ServerTemplateVersionList,
} from "@hype/contracts/staff-server-templates";
import {
	type QueryClient,
	queryOptions,
	useQueryClient,
} from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

export const TEMPLATES_API = "/api/servers/admin/templates";

const TEMPLATES_KEY = ["servers", "admin", "templates"] as const;
/** The servers report at each map change; nobody presses refresh. */
const REPORT_POLL_MS = 60_000;

/** Every template, with the pools, game modes and servers an editor picks from. */
export const templateListQuery = queryOptions({
	queryFn: () => api.get<ServerTemplateList>(TEMPLATES_API),
	queryKey: [...TEMPLATES_KEY, "list"],
	refetchInterval: livePoll(REPORT_POLL_MS),
});

export const templateQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<ServerTemplate>(`${TEMPLATES_API}/${id}`),
		queryKey: [...TEMPLATES_KEY, "template", id],
	});

export const templateVersionsQuery = (id: string) =>
	queryOptions({
		queryFn: () =>
			api.get<ServerTemplateVersionList>(`${TEMPLATES_API}/${id}/versions`),
		queryKey: [...TEMPLATES_KEY, "versions", id],
	});

async function keepTemplate(
	queryClient: QueryClient,
	template: ServerTemplate
) {
	queryClient.setQueryData(templateQuery(template.id).queryKey, template);
	await Promise.all([
		queryClient.invalidateQueries({ queryKey: templateListQuery.queryKey }),
		queryClient.invalidateQueries({
			queryKey: templateVersionsQuery(template.id).queryKey,
		}),
		queryClient.invalidateQueries({
			queryKey: ["servers", "admin", "server-changes"],
		}),
		// The pool and plugin screens show which servers are on a template.
		queryClient.invalidateQueries({
			queryKey: ["servers", "admin", "map-pools"],
		}),
		queryClient.invalidateQueries({
			queryKey: ["servers", "admin", "plugins"],
		}),
	]);
}

/** Put a saved template in the cache and refresh what is derived from it. */
export function useKeepTemplate(): (template: ServerTemplate) => Promise<void> {
	const queryClient = useQueryClient();
	return (template) => keepTemplate(queryClient, template);
}
