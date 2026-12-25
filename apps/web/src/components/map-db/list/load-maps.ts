// Server-side data for /maps (imports next/headers through lib/api: server
// components only): GET /api/maps and /api/maps/rows, public reads shared
// through Next's data cache (PUBLIC_READS), for the wall and the rows above it.
import type { MapList, MapRows } from "@hype/contracts/maps";

import { ApiError, apiGetPublic } from "@/lib/api";

import { apiQuery, type MapListState } from "./url-state";

export type MapDatabaseData =
	| {
			ok: true;
			list: MapList;
			/** The rows above the list; null while there is a search. */
			rows: MapRows | null;
	  }
	| { ok: false; message: string };

/** The rows of a mode. The list still shows when they do not come. */
async function loadRows({ mode, q }: MapListState): Promise<MapRows | null> {
	if (q) {
		return null;
	}
	try {
		return await apiGetPublic<MapRows>("/api/maps/rows", {
			mode: mode ?? undefined,
		});
	} catch {
		return null;
	}
}

/** Everything the map list needs for one URL state; never throws. */
export async function loadMapDatabase(
	state: MapListState
): Promise<MapDatabaseData> {
	try {
		const [list, rows] = await Promise.all([
			apiGetPublic<MapList>("/api/maps", apiQuery(state)),
			loadRows(state),
		]);
		return { list, ok: true, rows };
	} catch (error) {
		return {
			message:
				error instanceof ApiError
					? error.message
					: "The map list did not answer. Try again in a moment.",
			ok: false,
		};
	}
}
