"use client";

import {
	MAP_ADDS_PATH,
	type MapAdd,
	type MapAddList,
	type MapAddPlaces,
	type NewMapFile,
	type WorkshopMap,
} from "@hype/contracts/staff-map-adds";
import {
	type QueryClient,
	queryOptions,
	useQueryClient,
} from "@tanstack/react-query";
import type { Route } from "next";

import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

export const MAP_ADDS_HREF = "/admin/servers/map-adds" satisfies Route;

const MAP_ADDS_KEY = ["servers", "admin", "map-adds"] as const;
/** While the job works on a map, its steps change every few seconds. */
const WORKING_POLL_MS = 4000;
const IDLE_POLL_MS = 60_000;

const pollEvery = (list: MapAddList | undefined) =>
	list?.items.some((add) => add.open) ? WORKING_POLL_MS : IDLE_POLL_MS;

/** Every map staff added, newest first, with its steps and servers. */
export const mapAddListQuery = queryOptions({
	queryFn: () => api.get<MapAddList>(MAP_ADDS_PATH),
	queryKey: [...MAP_ADDS_KEY, "list"],
	refetchInterval: livePoll<MapAddList>(pollEvery),
});

/** A Workshop item, to look at before it is added. */
export const workshopMapQuery = (id: string) =>
	queryOptions({
		queryFn: () =>
			api.get<WorkshopMap>(`${MAP_ADDS_PATH}/workshop`, { item: id }),
		queryKey: [...MAP_ADDS_KEY, "workshop", id],
	});

export const tellAdded = (add: MapAdd): void => {
	toast.success(`${add.map} is being added. Follow it in the list below.`);
};

/** What POST /map-adds takes. */
export type NewMapAdd = MapAddPlaces &
	(
		| { files: NewMapFile[]; source: "upload" }
		| { map: string; source: "workshop"; workshopId: string }
	);

/** `key` stays the same when the same add is sent again. */
export const createMapAdd = (body: NewMapAdd, key?: string) =>
	api.post<MapAdd>(MAP_ADDS_PATH, body, { idempotencyKey: key });

/** All parts are there: the job may begin. */
export const startMapAdd = (id: string) =>
	api.post<MapAdd>(`${MAP_ADDS_PATH}/${id}/start`);

export const retryMapAdd = (id: string) =>
	api.post<MapAdd>(`${MAP_ADDS_PATH}/${id}/retry`);

/** Stops an add that is not finished; what is done already stays. */
export const removeMapAdd = (id: string) =>
	api.delete<{ ok: true }>(`${MAP_ADDS_PATH}/${id}`);

/** Reads the list again: which parts of an upload are there has changed. */
export function useRefreshMapAdds(): () => Promise<void> {
	const queryClient = useQueryClient();
	return () =>
		queryClient.invalidateQueries({ queryKey: mapAddListQuery.queryKey });
}

async function keepMapAdd(queryClient: QueryClient, add: MapAdd) {
	queryClient.setQueryData(mapAddListQuery.queryKey, (list) =>
		list
			? {
					...list,
					items: list.items.some((item) => item.id === add.id)
						? list.items.map((item) => (item.id === add.id ? add : item))
						: [add, ...list.items],
				}
			: list
	);
	await queryClient.invalidateQueries({ queryKey: mapAddListQuery.queryKey });
}

/** Put a map the API just answered with in the list, then refresh the list. */
export function useKeepMapAdd(): (add: MapAdd) => Promise<void> {
	const queryClient = useQueryClient();
	return (add) => keepMapAdd(queryClient, add);
}
