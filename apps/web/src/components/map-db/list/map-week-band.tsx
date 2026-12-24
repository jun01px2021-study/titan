import { getMapWeek } from "@/lib/map-week";

import { MapWeekCard } from "../shared/map-week-card";

/** The map of the week above the map list (titantf/titan#377). */
export async function MapWeekBand() {
	return <MapWeekCard className="mb-6" week={await getMapWeek()} />;
}
