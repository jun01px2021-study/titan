// GET /api/maps: every map the site knows (./catalog) as map cards, one per
// map with its versions (./versions), every number measured (see MapSummary
// in @hype/contracts/maps). The cards are built once per short window for
// everyone (viewer-independent) and searched, counted, sorted and paged in
// memory with the shared helpers of @hype/contracts/maps-list.
import type {
	MapList,
	MapListItem,
	MapListQuery,
	MapShot,
	MapSummary,
} from "@hype/contracts/maps";
import { isMenuPicture } from "@hype/contracts/maps-cover";
import { modeOfMap } from "@hype/contracts/maps-limits";
import {
	filterMapList,
	mapModeCounts,
	sortMapList,
	titleFromBsp,
	typedTitleFirst,
} from "@hype/contracts/maps-list";
import { groupMapVersions } from "@hype/contracts/maps-versions";
import {
	decodeCursor,
	encodeCursor,
	InvalidCursorError,
} from "@hype/db/lib/pagination";

import { getServerViews } from "../servers/live";
import { loadRotations } from "../servers/rotations";
import { BRIEF_STALE_MS, cached, STALE_MS } from "../stats/cache";
import { loadCatalog } from "./catalog";
import { mapKey } from "./keys";
import {
	type KnownMap,
	type LiveCounts,
	liveByMap,
	loadEntryFacts,
	type MapEntryFacts,
} from "./list-sources";
import { last30ByMap, NO_PLAY } from "./list-stats";
import { EMPTY_RATING } from "./rating";
import { familyItem, type MapFamily } from "./versions";

/** Cache keys of the list (`clearCache(MAP_LIST_CACHE)` drops them all). */
export const MAP_LIST_CACHE = "maps:list:";
/** Library, pools, records and pictures: staff edits show within a minute. */
const CATALOG_TTL_MS = 60_000;
/** Play numbers: the samples they read come every 5 minutes. */
const LAST30_TTL_MS = 5 * 60_000;
/** Players and servers now. */
const LIVE_TTL_MS = 15_000;

/** One map with all its versions; list cursors point at `id`. */
export interface MapCardGroup {
	family: MapFamily;
	/** Of the current version. */
	id: string;
	item: MapListItem;
}

/**
 * The library's thumbnail as a picture of unknown size: the map's own menu
 * picture, or a link staff pasted.
 */
export const thumbnailShot = (map: KnownMap): MapShot | null =>
	map.thumbnailUrl && map.addedAt
		? {
				camera: null,
				height: 0,
				id: map.id,
				kind: isMenuPicture(map.thumbnailUrl) ? "menu" : "upload",
				takenAt: map.addedAt.toISOString(),
				tint: null,
				url: map.thumbnailUrl,
				width: 0,
			}
		: null;

/** One card from its library row, record facts, play numbers and live counts. */
export function toSummary(
	map: KnownMap,
	facts: MapEntryFacts | undefined,
	last30: MapSummary["last30"] | undefined,
	live: LiveCounts | undefined
): MapSummary {
	return {
		addedAt: map.addedAt?.toISOString() ?? null,
		cover: facts?.cover ?? thumbnailShot(map),
		creators: facts?.creators ?? [],
		last30: last30 ?? NO_PLAY,
		mode: facts?.mode ?? modeOfMap(map.name),
		name: map.name,
		playersNow: live?.players ?? 0,
		rating: facts?.rating ?? EMPTY_RATING,
		rotationServers: live?.rotation ?? 0,
		serversNow: live?.servers ?? 0,
		title: facts?.title ?? titleFromBsp(map.name),
	};
}

/** Every map and its record facts, shared by the list and the map page. */
export const mapCatalog = () =>
	cached(
		`${MAP_LIST_CACHE}catalog`,
		CATALOG_TTL_MS,
		async () => {
			const maps = await loadCatalog();
			const facts = await loadEntryFacts(maps.map((m) => mapKey(m.name)));
			return { facts, maps };
		},
		BRIEF_STALE_MS
	);

const playNumbers = (names: string[], now: Date) =>
	cached(
		`${MAP_LIST_CACHE}last30`,
		LAST30_TTL_MS,
		() => last30ByMap(names, now),
		STALE_MS
	);

/** Players and servers now, and servers in rotation, per map (list and page). */
export const liveMapCounts = (now: Date) =>
	cached(`${MAP_LIST_CACHE}live`, LIVE_TTL_MS, async () => {
		const [{ views }, rotations] = await Promise.all([
			getServerViews(now.getTime(), false),
			loadRotations(),
		]);
		return liveByMap(views, rotations.values());
	});

/** Every map's card, each version on its own, unsorted. */
export async function allMapSummaries(now: Date): Promise<MapSummary[]> {
	const { facts, maps } = await mapCatalog();
	const [last30, live] = await Promise.all([
		playNumbers(
			maps.map((m) => m.name),
			now
		),
		liveMapCounts(now),
	]);
	return maps.map((map) => {
		const key = mapKey(map.name);
		return toSummary(map, facts.get(key), last30.get(key), live.get(key));
	});
}

/** Every map with its versions, unsorted. */
export const mapCardGroups = (now: Date): Promise<MapCardGroup[]> =>
	cached(`${MAP_LIST_CACHE}groups`, LIVE_TTL_MS, async () => {
		const [{ maps }, summaries] = await Promise.all([
			mapCatalog(),
			allMapSummaries(now),
		]);
		const idByName = new Map(maps.map((map) => [map.name, map.id]));
		return groupMapVersions(summaries).flatMap((family) => {
			const item = familyItem(family);
			return item ? [{ family, id: idByName.get(item.name) ?? "", item }] : [];
		});
	});

/**
 * Index of the first card after `cursor`: right after the card it names,
 * or, when that map left the list, at the position it held.
 */
function startOf(cursor: string | undefined, ids: readonly string[]): number {
	if (!cursor) {
		return 0;
	}
	const decoded = decodeCursor(cursor);
	if (!decoded || typeof decoded.value !== "number") {
		throw new InvalidCursorError();
	}
	const at = ids.indexOf(decoded.id);
	return at >= 0 ? at + 1 : Math.max(0, Math.min(decoded.value, ids.length));
}

/** One page of the list for a search, mode and sort. */
export async function listMaps(
	query: MapListQuery,
	now = new Date()
): Promise<MapList> {
	const groups = await mapCardGroups(now);
	const idByName = new Map(groups.map((g) => [g.item.name, g.id]));
	const maps = groups.map((g) => g.item);
	const matching = typedTitleFirst(
		sortMapList(
			filterMapList(maps, { mode: query.mode ?? null, q: query.q }),
			query.sort
		),
		query.q
	);
	const ids = matching.map((m) => idByName.get(m.name) ?? "");
	const start = startOf(query.cursor, ids);
	const items = matching.slice(start, start + query.limit);
	const end = start + items.length;
	const last = items.at(-1);
	return {
		items,
		modes: mapModeCounts(maps, query.q),
		nextCursor:
			last && end < matching.length
				? encodeCursor(end, idByName.get(last.name))
				: null,
		total: matching.length,
	};
}
