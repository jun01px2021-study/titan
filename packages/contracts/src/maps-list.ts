// Pure helpers of the map list (GET /api/maps, apps/server
// services/maps/list.ts): the title from a BSP name, search, mode counts and
// the sort orders. Zod-free, so the web can use them without a schema chunk.
import type { MapMode, MapModeCount, MapSort, MapSummary } from "./maps";
import { splitMapVersion } from "./maps-versions";

/** A version tag in the middle of a name ("pl_lake_b2_night"). */
const VERSION_WORD_RE = /^(v|rc|b|a)\d+[a-z]?$/;

/**
 * Display title from a BSP name: the words after the mode prefix, without
 * version tags, capitalised ("cp_badlands" -> "Badlands",
 * "pl_upward_rc2" -> "Upward", "mvm_swirl_event_rc8a" -> "Swirl Event").
 * Falls back to the name itself.
 */
export function titleFromBsp(name: string): string {
	const { base } = splitMapVersion(name);
	const parts = base.split("_").slice(1).filter(Boolean);
	const words = parts.filter((p) => !VERSION_WORD_RE.test(p));
	const use = words.length > 0 ? words : parts;
	return (
		use.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") ||
		name.trim().slice(0, base.length)
	);
}

/** Lower-case words of a search ("Dust  Bowl" -> ["dust", "bowl"]). */
const searchWords = (q: string) => q.toLowerCase().split(" ").filter(Boolean);

/** A map, with its other versions where the list has them. */
type Searchable = Pick<MapSummary, "creators" | "name" | "title"> & {
	versions?: readonly { name: string }[];
};

/**
 * True when every word of `q` is in the map's BSP name, the name of one of
 * its versions, its title or a creator.
 */
export function matchesMapSearch(map: Searchable, q: string): boolean {
	const terms = searchWords(q);
	if (terms.length === 0) {
		return true;
	}
	const haystack = [
		map.name,
		map.title,
		...map.creators.map((c) => c.name),
		...(map.versions ?? []).map((v) => v.name),
	]
		.join(" ")
		.toLowerCase();
	return terms.every((term) => haystack.includes(term));
}

/** Maps matching the search and, when given, the mode. */
export function filterMapList<T extends MapSummary>(
	maps: readonly T[],
	{ mode, q }: { mode: MapMode | null; q: string }
): T[] {
	return maps.filter(
		(map) => (mode === null || map.mode === mode) && matchesMapSearch(map, q)
	);
}

const byTitle = (a: MapSummary, b: MapSummary) =>
	a.title.localeCompare(b.title, "en", { sensitivity: "base" }) ||
	a.name.localeCompare(b.name, "en");

const addedTime = (map: MapSummary) =>
	map.addedAt ? Date.parse(map.addedAt) || 0 : 0;

const COMPARE: Record<MapSort, (a: MapSummary, b: MapSummary) => number> = {
	name: byTitle,
	newest: (a, b) => addedTime(b) - addedTime(a) || byTitle(a, b),
	played: (a, b) =>
		b.last30.secondsPlayed - a.last30.secondsPlayed ||
		b.playersNow - a.playersNow ||
		byTitle(a, b),
	players: (a, b) =>
		b.playersNow - a.playersNow ||
		b.last30.secondsPlayed - a.last30.secondsPlayed ||
		byTitle(a, b),
	// Unrated maps last; among equal averages, more votes first.
	rating: (a, b) =>
		Number(b.rating.count > 0) - Number(a.rating.count > 0) ||
		b.rating.average - a.rating.average ||
		b.rating.count - a.rating.count ||
		byTitle(a, b),
};

/** A sorted copy; ties fall back to the title, so the order is stable. */
export function sortMapList<T extends MapSummary>(
	maps: readonly T[],
	sort: MapSort
): T[] {
	return [...maps].sort(COMPARE[sort]);
}

/** Sorted maps with the ones whose whole title was typed before the rest. */
export function typedTitleFirst<T extends Pick<MapSummary, "title">>(
	maps: readonly T[],
	q: string
): T[] {
	const typed = searchWords(q).join(" ");
	const isTyped = (map: T) => map.title.toLowerCase() === typed;
	return [...maps.filter(isTyped), ...maps.filter((map) => !isTyped(map))];
}

/** Maps per mode among those matching `q` (modes with none left out). */
export function mapModeCounts(
	maps: readonly MapSummary[],
	q: string
): MapModeCount[] {
	const counts = new Map<MapMode, number>();
	for (const map of maps) {
		if (matchesMapSearch(map, q)) {
			counts.set(map.mode, (counts.get(map.mode) ?? 0) + 1);
		}
	}
	return [...counts].map(([mode, count]) => ({ count, mode }));
}
