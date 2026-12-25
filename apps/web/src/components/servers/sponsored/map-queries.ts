"use client";

import {
	isOpenSponsoredMap,
	SPONSORED_MAP_PARTS_PATH,
	type SponsoredMap,
	type SponsoredMapList,
} from "@hype/contracts/sponsored-map-uploads";
import type { NewMapFile } from "@hype/contracts/staff-map-adds";
import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";

import { api, errorMessage, withQuery } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

import { usePartsUpload } from "../admin/map-adds/use-parts-upload";
import { sponsoredApi, sponsoredPanelQuery } from "./panel-queries";

/** While the files are checked or the map goes to the server. */
const WORKING_POLL_MS = 10_000;
/** While staff have it. */
const OPEN_POLL_MS = 60_000;

const isMoving = ({ rollout, state }: SponsoredMap): boolean =>
	state === "checking" || rollout === "adding";

function pollEvery(list: SponsoredMapList | undefined): number | false {
	if (list?.items.some(isMoving)) {
		return WORKING_POLL_MS;
	}
	return list?.items.some(({ state }) => isOpenSponsoredMap(state))
		? OPEN_POLL_MS
		: false;
}

/** The maps uploaded for one sponsored server, newest first. */
export const sponsoredMapsQuery = (serverId: string) =>
	queryOptions({
		queryFn: () => api.get<SponsoredMapList>(sponsoredApi(serverId, "/maps")),
		queryKey: ["servers", "sponsored", "maps", serverId],
		refetchInterval: livePoll<SponsoredMapList>(pollEvery),
	});

/** Reads the maps and the panel's "Recent changes" again. */
function useRefreshMaps(serverId: string): () => Promise<void> {
	const queryClient = useQueryClient();
	return async () => {
		await Promise.all([
			queryClient.invalidateQueries({
				queryKey: sponsoredMapsQuery(serverId).queryKey,
			}),
			queryClient.invalidateQueries({
				queryKey: sponsoredPanelQuery(serverId).queryKey,
			}),
		]);
	};
}

export const tellSent = ({ map }: SponsoredMap): void => {
	toast.success(`${map} was sent to staff.`);
};

/** The upload of a map for one sponsored server. */
export function useSponsoredMapUpload(serverId: string) {
	const queryClient = useQueryClient();
	const refresh = useRefreshMaps(serverId);
	return usePartsUpload<SponsoredMap, { files: NewMapFile[] }>({
		create: (body, idempotencyKey) =>
			api.post<SponsoredMap>(sponsoredApi(serverId, "/maps"), body, {
				idempotencyKey,
			}),
		keep: (sent) => {
			queryClient.setQueryData(sponsoredMapsQuery(serverId).queryKey, (list) =>
				list
					? {
							...list,
							items: [sent, ...list.items.filter(({ id }) => id !== sent.id)],
						}
					: list
			);
			return refresh();
		},
		partUrl: ({ id }, { file, part }) =>
			withQuery(SPONSORED_MAP_PARTS_PATH, {
				file,
				part,
				serverId,
				uploadId: id,
			}),
		refresh,
		start: ({ id }) =>
			api.post<SponsoredMap>(sponsoredApi(serverId, `/maps/${id}/submit`)),
	});
}

export type SponsoredMapUpload = ReturnType<typeof useSponsoredMapUpload>;

/** Deletes an upload staff have not decided on. */
export function useDeleteSponsoredMap(
	serverId: string,
	onDeleted: (id: string) => void
) {
	const refresh = useRefreshMaps(serverId);
	return useMutation({
		mutationFn: ({ id }: SponsoredMap) =>
			api.delete<{ ok: true }>(sponsoredApi(serverId, `/maps/${id}`)),
		onError: (error) =>
			toast.error(errorMessage(error, "The map could not be deleted")),
		onSettled: refresh,
		onSuccess: (_, { id, map }) => {
			onDeleted(id);
			toast.success(`${map} was deleted`);
		},
	});
}
