// Every file the stage can ask the asset folder for, worked out the way the
// stage builds its URLs (./assets): the files it names by class, and the ones
// the indexes name (item catalogs, the skin indexes, the maps index). The
// live asset check (apps/web/scripts/check-assets.ts) and the manifest test
// use it, so a file the stage can request is never only found by a page.
// No three.js, no fetch.

import type { TfClass } from "@hype/tf-equipped";

import {
	catalogUrl,
	classModelUrl,
	clipIndexUrl,
	clipsUrl,
	iconUrl,
	isFullUrl,
	itemModelUrl,
	robotModelUrl,
	skinIndexUrl,
	skinTextureUrl,
	stanceUrl,
} from "./assets";
import type { ClassCatalog } from "./catalog";
import { GOLD_SHINE } from "./gold";
import { type MapsIndex, mapFileUrl, mapsIndexUrl } from "./maps";

/** The skin indexes: BLU's (RED is the models' own look) and the gold weapons'. */
export const SKIN_INDEXES = ["blu", "gold"] as const;

/** The files of one class: model, robot models, stand poses, clips and their index, catalog. */
export function classFiles(base: string, cls: TfClass): string[] {
	const robots = [false, true].map((giant) => robotModelUrl(base, cls, giant));
	return [
		classModelUrl(base, cls),
		...new Set(robots),
		stanceUrl(base, cls),
		clipsUrl(base, cls),
		clipIndexUrl(base, cls),
		catalogUrl(base, cls),
	];
}

/** The index files every page with a stage can read, and the one reflection
 * all gold weapons share. */
export function indexFiles(base: string): string[] {
	return [
		mapsIndexUrl(base),
		...SKIN_INDEXES.map((skin) => skinIndexUrl(base, skin)),
		skinTextureUrl(base, GOLD_SHINE),
	];
}

/** Item models (the item, its lights, a second model, every style's) and icons.
 * An item with no 3D model yet (`nm`) names no model file, and a picture with
 * its own address is not in the asset folder. */
export function catalogFiles(base: string, catalog: ClassCatalog): string[] {
	const out = new Set<string>();
	for (const entry of Object.values(catalog.items)) {
		const models = entry.nm
			? []
			: [
					entry.m,
					entry.l,
					entry.x,
					...Object.values(entry.st ?? {}).map((style) => style.m),
				];
		for (const model of models) {
			if (model) {
				out.add(itemModelUrl(base, model));
			}
		}
		if (entry.i && !isFullUrl(entry.i)) {
			out.add(iconUrl(base, entry.i));
		}
	}
	return [...out];
}

/** The textures a skin index names. */
export function skinFiles(
	base: string,
	index: { materials: Record<string, { map?: string }> }
): string[] {
	const out = new Set<string>();
	for (const look of Object.values(index.materials)) {
		if (look.map) {
			out.add(skinTextureUrl(base, look.map));
		}
	}
	return [...out];
}

/** Each map's GLB, sky faces and baked light. */
export function mapFiles(base: string, index: MapsIndex): string[] {
	const out = new Set<string>();
	for (const map of index.maps) {
		out.add(mapFileUrl(base, map.file));
		for (const face of map.sky?.faces ?? []) {
			out.add(mapFileUrl(base, face));
		}
		if (map.light) {
			out.add(mapFileUrl(base, map.light.atlas));
			out.add(mapFileUrl(base, map.light.probes));
		}
	}
	return [...out];
}
