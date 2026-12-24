// The `map-week` job (titantf/titan#377): gives a new week its map, takes last
// week's map out of the pools again and, while staff have it switched on, puts
// the new one in. Safe to run again at any time.
import { fillWeek, mapWeekSettings } from "./pick";
import { addToPools, takeOutOld } from "./pools";

export interface MapWeekRun {
	/** Pools that got the map in this run. */
	added: number;
	map: string | null;
	/** Pools an old map could not be taken out of yet. */
	stuck: number;
}

export async function runMapWeek(now = new Date()): Promise<MapWeekRun> {
	const week = await fillWeek(now);
	const { live } = await mapWeekSettings();
	const stuck = await takeOutOld(live ? week : null);
	const added = live && week ? await addToPools(week, stuck, now) : 0;
	return { added, map: week?.map ?? null, stuck: stuck.size };
}
