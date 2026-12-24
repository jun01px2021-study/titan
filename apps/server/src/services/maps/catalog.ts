// Which maps the site knows (titantf/titan#1988): the library staff keep, the
// servers' map pools and the maps our servers reported. A map staff put in a
// pool is in the list, the search and the sitemap at once, played or not.
import { createHash } from "node:crypto";
import { heldMap } from "@hype/contracts/held-maps";
import { MAP_NAME_RE } from "@hype/contracts/maps-limits";
import { bareMap } from "@hype/contracts/server-rotation";
import { type PoolCategory, playedMaps } from "@hype/contracts/staff-map-pools";
import { MapEntryModel, MapPoolModel } from "@hype/db";
import type { Types } from "mongoose";

import { workshopMapName } from "../servers/map-pools/workshop-names";
import { mapKey } from "./keys";
import { type KnownMap, loadLibrary } from "./list-sources";

/** A map of the list. */
export interface CatalogMap extends KnownMap {
	/** In the library staff keep; `addedAt` is only known for those. */
	library: boolean;
}

interface PoolRow {
	_id: Types.ObjectId;
	categories?: PoolCategory[];
	maps: { group?: string | null; map: string; off?: boolean }[];
}

export interface PoolMap {
	name: string;
	/** When the first pool that has it was made. */
	since: Date;
}

/**
 * The maps of every pool, each once, as the pool spells them: the ones it
 * plays, without those on hold (no server gets them, see game-read.ts).
 */
export async function loadPoolMaps(): Promise<PoolMap[]> {
	const pools = await MapPoolModel.find({})
		.select("categories maps.group maps.map maps.off")
		.sort({ _id: 1 })
		.lean<PoolRow[]>();
	const byKey = new Map<string, PoolMap>();
	for (const pool of pools) {
		for (const { map } of playedMaps(pool)) {
			const name = bareMap(workshopMapName(map.trim()));
			const key = mapKey(name);
			if (MAP_NAME_RE.test(name) && !heldMap(map) && !byKey.has(key)) {
				byKey.set(key, { name, since: pool._id.getTimestamp() });
			}
		}
	}
	return [...byKey.values()];
}

/** An id for a map without a row of its own: list cursors need an ObjectId. */
const idOfName = (name: string): string =>
	createHash("sha256").update(mapKey(name)).digest("hex").slice(0, 24);

/** Every map once, whatever its case: library, then pools, then records. */
export async function loadCatalog(): Promise<CatalogMap[]> {
	const [library, pools, records] = await Promise.all([
		loadLibrary(),
		loadPoolMaps(),
		MapEntryModel.find({}, { name: 1 })
			.sort({ _id: 1 })
			.lean<{ _id: Types.ObjectId; name: string }[]>(),
	]);
	const byKey = new Map<string, CatalogMap>(
		library.map((map) => [mapKey(map.name), { ...map, library: true }])
	);
	const add = (id: string, name: string) => {
		if (!byKey.has(mapKey(name))) {
			byKey.set(mapKey(name), {
				addedAt: null,
				id,
				library: false,
				name,
				thumbnailUrl: "",
			});
		}
	};
	for (const { name } of pools) {
		add(idOfName(name), name);
	}
	for (const { _id, name } of records) {
		add(String(_id), name);
	}
	return [...byKey.values()];
}
