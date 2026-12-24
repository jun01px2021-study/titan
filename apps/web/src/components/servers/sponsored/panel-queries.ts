"use client";

import type {
	SponsoredMachine,
	SponsoredServerPanel,
} from "@hype/contracts/sponsored-server-panel";
import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";

import { api, errorMessage } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

const KEY = ["servers", "sponsored"] as const;
const MACHINE_POLL_MS = 15_000;
/** While it starts or stops. */
const BUSY_POLL_MS = 5000;
const MOVING: ReadonlySet<string | null> = new Set([
	"installing",
	"starting",
	"stopping",
]);

export const sponsoredApi = (id: string, path = "") =>
	`/api/servers/sponsored/${id}${path}`;

export const sponsoredPanelQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<SponsoredServerPanel>(sponsoredApi(id)),
		queryKey: [...KEY, "panel", id],
	});

export const sponsoredMachineQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<SponsoredMachine>(sponsoredApi(id, "/machine")),
		queryKey: [...KEY, "machine", id],
		refetchInterval: livePoll<SponsoredMachine>((data) => {
			if (data?.connection === "none") {
				return false;
			}
			return MOVING.has(data?.state ?? null) ? BUSY_POLL_MS : MACHINE_POLL_MS;
		}),
		retry: false,
	});

/** A save of one part of the panel; every one of them answers the new panel. */
export function useSavePanel<T>(
	id: string,
	{
		done,
		failed,
		request,
	}: {
		done: (panel: SponsoredServerPanel) => string;
		failed: string;
		request: (input: T) => Promise<SponsoredServerPanel>;
	}
) {
	const queryClient = useQueryClient();
	const { queryKey } = sponsoredPanelQuery(id);
	return useMutation({
		mutationFn: request,
		onError: (error) => {
			toast.error(errorMessage(error, failed));
			// Somebody else may have changed it: show what is saved now.
			queryClient.invalidateQueries({ queryKey });
		},
		onSuccess: (panel) => {
			queryClient.setQueryData(queryKey, panel);
			toast.success(done(panel));
		},
	});
}
