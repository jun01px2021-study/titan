// What a save of a map pool stores: a rotation as it always was, or a
// Multi-Mod pool with its categories (titantf/titan#1511). A pool without a
// type is a rotation, and nothing more than before is written for it.
import {
	categoriesOf,
	cleanNote,
	fullCategory,
	fullPoolMap,
	multimodProblem,
} from "@hype/contracts/multimod-pool";
import {
	type PoolCategory,
	type PoolMap,
	type PoolType,
	playedMaps,
	poolEntryKey,
	poolMapsProblem,
} from "@hype/contracts/staff-map-pools";

import { badRequest } from "../../../lib/errors";
import { POOL_MISSIONS, withKnownMissions } from "./catalog";

/** What staff edit; the rest of a pool is bookkeeping. */
export interface PoolContent {
	/** Multi-Mod only. */
	categories?: PoolCategory[];
	description: string;
	maps: PoolMap[];
	name: string;
	/** Left out: a rotation. */
	type?: PoolType;
}

export const isMultimod = (
	pool: { type?: string | null } | null | undefined
): boolean => pool?.type === "multimod";

/** 400 in words staff can act on. */
function refuse(problem: string | null): void {
	if (problem) {
		throw badRequest(problem);
	}
}

/** The maps as a rotation has them, checked. */
function checkedMaps(maps: readonly PoolMap[]): PoolMap[] {
	const clean = withKnownMissions(maps);
	refuse(poolMapsProblem(clean, POOL_MISSIONS));
	return clean;
}

const hasExtras = ({ note, off, options }: PoolMap) =>
	Boolean(note || off || options?.length);

function rotationContent(
	before: PoolContent | null,
	next: Partial<PoolContent>
): PoolMap[] {
	if (next.categories?.length || next.maps?.some(hasExtras)) {
		throw badRequest(
			"Only a Multi-Mod pool has categories, options, notes and maps that are off"
		);
	}
	return next.maps ? checkedMaps(next.maps) : (before?.maps ?? []);
}

/**
 * The maps of a Multi-Mod pool with every field there. A field an edit leaves
 * out stays as it is stored, so an editor that does not know the options of a
 * map cannot wipe them.
 */
function fullMaps(
	before: PoolContent | null,
	next: Partial<PoolContent>
): PoolMap[] {
	const had = before?.maps ?? [];
	const stored = new Map(
		withKnownMissions(had).map((entry, at) => [poolEntryKey(entry), had[at]])
	);
	const wanted = next.maps ?? had;
	return withKnownMissions(wanted).map((entry, at) => {
		const was = stored.get(poolEntryKey(entry));
		const sent = wanted[at];
		return fullPoolMap({
			...entry,
			note: cleanNote(sent?.note ?? was?.note ?? ""),
			off: sent?.off ?? was?.off,
			options: sent?.options ?? was?.options,
		});
	});
}

function multimodContent(
	before: PoolContent | null,
	next: Partial<PoolContent>
): Pick<PoolContent, "categories" | "maps" | "type"> {
	const stored = isMultimod(before) ? (before?.categories ?? []) : undefined;
	// A rename alone goes through, also when a map has been put on hold since.
	if (stored && !(next.maps || next.categories)) {
		return { categories: stored, maps: before?.maps ?? [], type: "multimod" };
	}
	const maps = fullMaps(before, next);
	const categories = (next.categories ?? stored ?? categoriesOf(maps)).map(
		(category) => ({
			...fullCategory(category),
			note: cleanNote(category.note ?? ""),
		})
	);
	refuse(poolMapsProblem(maps, POOL_MISSIONS));
	refuse(multimodProblem(categories, maps));
	return { categories, maps, type: "multimod" };
}

/**
 * The content of a pool after a save of `next` over `before` (null: a new
 * pool), or 400. A Multi-Mod pool that becomes a rotation keeps the maps that
 * are on; its options are in the version before.
 */
export function nextContent(
	before: PoolContent | null,
	next: Partial<PoolContent>
): PoolContent {
	const words = {
		description: next.description ?? before?.description ?? "",
		name: next.name ?? before?.name ?? "",
	};
	const type = next.type ?? before?.type;
	if (type === "multimod") {
		return { ...words, ...multimodContent(before, next) };
	}
	if (!isMultimod(before)) {
		return { ...words, maps: rotationContent(before, next) };
	}
	const maps = playedMaps({
		categories: next.categories ?? before?.categories,
		maps: fullMaps(before, next),
	});
	return {
		...words,
		categories: [],
		maps: checkedMaps(maps),
		type: "rotation",
	};
}
