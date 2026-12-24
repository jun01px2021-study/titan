// The map of the week (titantf/titan#377) for the home page and the maps
// page, read once per request on the server through the site's public read.
import type { MapWeek } from "@hype/contracts/map-week";
import { cache } from "react";

import { apiGetPublic } from "./api";

/** Null while there is none, and when the read fails: nothing shows then. */
export const getMapWeek = cache(async (): Promise<MapWeek | null> => {
	try {
		const week = await apiGetPublic<MapWeek>("/api/maps/week");
		return week.map ? week : null;
	} catch {
		return null;
	}
});
