// Where the stage finds its files. Everything sits under one base URL, laid
// out the way tools/tf-assets writes it:
//
//   <base>/classes/<class>.glb       the nine class models (idle and proud clips)
//   <base>/robots/<class>.glb        its robot of Mann vs. Machine (mdl_glb.py --web)
//   <base>/robots/<class>-giant.glb  the giant one, for the classes TF2 has one of
//   <base>/stances/<class>.json      TF2's stand poses per weapon slot
//   <base>/anims/<class>.glb         TF2's animations per class (anims.py)
//   <base>/anims/<class>.json        their clip index: name, length, loop...
//   <base>/anims/<class>/<clip>.glb  the clips the index marks "own"
//   <base>/models/<item path>.glb    converted item models, by TF2 model path
//   <base>/icons/<icon path>.webp    backpack icons
//   <base>/items-<class>.json        the item catalog of one class
//   <base>/effects.json              unusual effect names by id
//   <base>/skins/blu.json            what BLU changes per RED material (skins.py)
//   <base>/skins/<texture>.webp      the BLU textures it names
//   <base>/skins/gold.json           the gold weapons' textures (gold.py)
//   <base>/paints/<kit>.json         how TF2 lays one war paint (paints.py)
//   <base>/paints/<picture>.webp     the patterns and weapon parts it names
//   <base>/maps/index.json           the TF2 maps a scene can stand in (maps.py)
//
// The item data (items-<class>.json, effects.json, skins.json, taunts.json,
// unusuals.json) is kept up to date by titan.tf itself, so on titan.tf it is
// asked for there first and the copy in the asset folder is the fallback
// (fetchDataFile).

import type { TfClass } from "@hype/tf-equipped";

import { promiseCache } from "./cache";
import { GIANT_ROBOTS } from "./classes";

export const DEFAULT_ASSET_BASE = "/assets/tf";
/** Where titan.tf serves the item data it keeps up to date. */
export const DATA_FILES_URL = "/api/tf2-data/files";

const BACKSLASHES = /\\/g;
const MODELS_PREFIX = /^\/?models\//i;
const MODEL_EXTENSION = /\.(mdl|glb)$/i;
/** On the web, or a picture of the site itself ("/art/items/floss.webp"). */
const FULL_URL = /^(https:\/\/|\/)/i;

/** Cleans a base URL: no trailing slash. */
export function assetBase(base: string | undefined): string {
	// A loop, not /\/+$/: that regex rescans every run of slashes in the text.
	const text = base ?? DEFAULT_ASSET_BASE;
	let end = text.length;
	while (end > 0 && text[end - 1] === "/") {
		end -= 1;
	}
	return text.slice(0, end);
}

export function classModelUrl(base: string, cls: string): string {
	return `${base}/classes/${cls}.glb`;
}

/** A class's robot. One without a giant model of its own (GIANT_ROBOTS) is
 * the same robot at any size, as in the game. */
export function robotModelUrl(base: string, cls: TfClass, giant: boolean) {
	const model = giant && GIANT_ROBOTS.has(cls) ? `${cls}-giant` : cls;
	return `${base}/robots/${model}.glb`;
}

export function stanceUrl(base: string, cls: string): string {
	return `${base}/stances/${cls}.json`;
}

export function clipsUrl(base: string, cls: string): string {
	return `${base}/anims/${cls}.glb`;
}

/** The file of a clip that has one of its own, not in the class's. */
export function ownClipUrl(base: string, cls: string, name: string): string {
	return `${base}/anims/${cls}/${name}.glb`;
}

export function clipIndexUrl(base: string, cls: string): string {
	return `${base}/anims/${cls}.json`;
}

/**
 * The GLB of an item, by its TF2 model path under models/ without .mdl,
 * such as "player/items/soldier/soldier_hat". A leading "models/" and a
 * trailing ".mdl" or ".glb" are tolerated.
 */
export function itemModelUrl(base: string, model: string): string {
	const clean = model
		.replace(BACKSLASHES, "/")
		.replace(MODELS_PREFIX, "")
		.replace(MODEL_EXTENSION, "");
	return `${base}/models/${clean}.glb`;
}

/** Whether a picture has an address of its own, not an icon path. */
export function isFullUrl(picture: string): boolean {
	return FULL_URL.test(picture);
}

/** A picture of the item data: an icon path under the asset folder, or the
 * full address some newer pictures have. */
export function iconUrl(base: string, icon: string): string {
	return isFullUrl(icon) ? icon : `${base}/icons/${icon}.webp`;
}

/** The item data file of one class. */
export function catalogFile(cls: string): string {
	return `items-${cls}.json`;
}

export function catalogUrl(base: string, cls: string): string {
	return `${base}/${catalogFile(cls)}`;
}

/** The index of what a team's skin changes, such as skins/blu.json. */
export function skinIndexUrl(base: string, team: string): string {
	return `${base}/skins/${team}.json`;
}

/** A team skin's texture, by its path under TF2's materials/. */
export function skinTextureUrl(base: string, texture: string): string {
	return `${base}/skins/${texture}.webp`;
}

/** The recipe of a war paint, by its paint kit's number (paint-plan.ts). */
export function paintUrl(base: string, kit: number): string {
	return `${base}/paints/${kit}.json`;
}

/** A picture a war paint is laid from, by its path under materials/. */
export function paintTextureUrl(base: string, picture: string): string {
	return `${base}/paints/${picture}.webp`;
}

/** A file that did not answer, with the status it gave. */
export class AssetError extends Error {
	readonly status: number;

	constructor(url: string, status: number) {
		super(`${url}: ${status}`);
		this.name = "AssetError";
		this.status = status;
	}
}

/** JSON files by URL, fetched once a page; a failure is retried next time. */
const jsonFiles = promiseCache(async (url): Promise<unknown> => {
	const answer = await fetch(url);
	if (!answer.ok) {
		throw new AssetError(url, answer.status);
	}
	return answer.json();
});

export function fetchJsonOnce<T>(url: string): Promise<T> {
	return jsonFiles.get(url) as Promise<T>;
}

/** Item data files of titan.tf by name, each asked for once a page. */
const dataFiles = promiseCache(async (name): Promise<unknown> => {
	try {
		return await fetchJsonOnce(`${DATA_FILES_URL}/${name}`);
	} catch {
		return fetchJsonOnce(`${DEFAULT_ASSET_BASE}/${name}`);
	}
});

/**
 * One file of the item data, such as "items-scout.json" or "skins.json". On
 * titan.tf (the default base) the published data answers, and the asset
 * folder's own copy when that fails; any other base has only its own files.
 */
export function fetchDataFile<T>(base: string, name: string): Promise<T> {
	return base === DEFAULT_ASSET_BASE
		? (dataFiles.get(name) as Promise<T>)
		: fetchJsonOnce<T>(`${base}/${name}`);
}
