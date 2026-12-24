// Edits of a Multi-Mod pool (titantf/titan#1511) before the save: categories,
// their maps, the kind of the pool and the import of a umc_mapcycle.txt. Pure,
// so every edit is covered by a test.
import { heldMap } from "@hype/contracts/held-maps";
import {
	categoriesOf,
	cleanNote,
	fullCategory,
	fullPoolMap,
	type MultimodImport,
	multimodProblem,
	poolFromUmc,
} from "@hype/contracts/multimod-pool";
import {
	isPoolMap,
	type PoolCategory,
	type PoolMap,
	type PoolOption,
	type PoolType,
	playedMaps,
	poolEntryKey,
	poolEntryLabel,
	poolMapsProblem,
} from "@hype/contracts/staff-map-pools";
import {
	type UmcScope,
	umcOption,
	umcOptionProblem,
} from "@hype/contracts/umc-options";

import { countLabel } from "@/lib/format";

import { addEntries, moveItem, type PoolDraft } from "./pool-draft";

/** The part of a draft these edits change. */
export type PoolContent = Pick<PoolDraft, "categories" | "maps">;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const NOMINATE_GROUP = "nominate_group";

/** A new category offers one map a vote, like the groups of a rotation do. */
export const newCategory = (): PoolCategory =>
	fullCategory({ name: "", options: [{ key: "maps_invote", value: "1" }] });

/** An option that sends nominations to a category follows its new name. */
const renamedOptions = (
	options: readonly PoolOption[] | undefined,
	from: string,
	to: string
): PoolOption[] =>
	(options ?? []).map((option) =>
		same(option.key, NOMINATE_GROUP) && same(option.value, from)
			? { ...option, value: to }
			: option
	);

/** Put `next` in the place of a category. Its maps follow a new name. */
export function changeCategory(
	{ categories, maps }: PoolContent,
	name: string,
	next: PoolCategory
): PoolContent {
	const swapped = categories.map((c) => (c.name === name ? next : c));
	if (next.name === name) {
		return { categories: swapped, maps: [...maps] };
	}
	return {
		categories: swapped.map((c) => ({
			...c,
			options: renamedOptions(c.options, name, next.name),
		})),
		maps: maps.map((entry) => ({
			...entry,
			group: entry.group === name ? next.name : entry.group,
			options: renamedOptions(entry.options, name, next.name),
		})),
	};
}

/** Take a category out, with its maps. */
export const removeCategory = (
	{ categories, maps }: PoolContent,
	name: string
): PoolContent => ({
	categories: categories.filter((c) => c.name !== name),
	maps: maps.filter((entry) => entry.group !== name),
});

/** Why a category cannot have this name; null when it can. */
export function categoryNameProblem(
	categories: readonly PoolCategory[],
	name: string,
	/** The name it has now; null for a new category. */
	before: string | null
): string | null {
	const wanted = name.trim();
	if (!wanted) {
		return "Give the category a name.";
	}
	if (categories.some((c) => c.name !== before && same(c.name, wanted))) {
		return `There is a category ${wanted} already.`;
	}
	const problem = multimodProblem([{ name: wanted }], []);
	return problem ? `${problem}.` : null;
}

/** Why a note cannot be saved; null when it can. */
export function noteProblem(note: string): string | null {
	const problem = multimodProblem([{ name: "x", note: cleanNote(note) }], []);
	const text = problem?.replace("Category x: ", "");
	return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}.` : null;
}

/** Why an option cannot be saved, with the name staff see; null when it can. */
export function optionProblem(
	scope: UmcScope,
	option: PoolOption
): string | null {
	const problem = umcOptionProblem(scope, option);
	if (!problem) {
		return null;
	}
	const label = umcOption(scope, option.key)?.label;
	return label && problem.startsWith(option.key)
		? `${label}${problem.slice(option.key.length)}.`
		: `${problem}.`;
}

/** Add maps to the end of a category. One on hold comes in switched off. */
export function addToCategory(
	maps: readonly PoolMap[],
	group: string,
	names: readonly string[]
): PoolMap[] {
	const next = addEntries(
		maps,
		names.map((map) => ({ group, map }))
	);
	return next.map((entry, at) =>
		at >= maps.length && heldMap(entry.map) ? { ...entry, off: true } : entry
	);
}

/** Put `next` in the place of the map with this `poolEntryKey`. */
export const changeEntry = (
	maps: readonly PoolMap[],
	key: string,
	next: PoolMap
): PoolMap[] =>
	maps.map((entry) => (poolEntryKey(entry) === key ? next : entry));

/**
 * Move a map to place `to` among the maps in `keys` (one category). The maps
 * of other categories keep their places in the pool.
 */
export function moveWithin(
	maps: readonly PoolMap[],
	keys: readonly string[],
	key: string,
	to: number
): PoolMap[] {
	const wanted = new Set(keys);
	const slots = maps.flatMap((entry, at) =>
		wanted.has(poolEntryKey(entry)) ? [at] : []
	);
	const own = slots.flatMap((at) => maps[at] ?? []);
	const from = own.findIndex((entry) => poolEntryKey(entry) === key);
	const next = [...maps];
	for (const [i, entry] of moveItem(own, from, to).entries()) {
		next[slots[i] ?? 0] = entry;
	}
	return next;
}

/**
 * Move or copy maps to the end of a category, with their options and notes.
 * A map that is in there already stays where it is.
 */
export function putInCategory(
	maps: readonly PoolMap[],
	keys: readonly string[],
	group: string,
	how: "copy" | "move"
): { done: number; maps: PoolMap[] } {
	const wanted = new Set(keys);
	const there = new Set(maps.map(poolEntryKey));
	const gone = new Set<string>();
	const added: PoolMap[] = [];
	for (const entry of maps) {
		const key = poolEntryKey(entry);
		const next = { ...entry, group };
		if (wanted.has(key) && !there.has(poolEntryKey(next))) {
			there.add(poolEntryKey(next));
			gone.add(key);
			added.push(next);
		}
	}
	const rest =
		how === "copy" ? maps : maps.filter((e) => !gone.has(poolEntryKey(e)));
	return { done: added.length, maps: [...rest, ...added] };
}

/** The pool as the other kind. */
export function withType(
	{ categories, maps }: PoolContent,
	type: PoolType
): PoolContent & { type: PoolType } {
	if (type === "multimod") {
		return {
			categories: categoriesOf(maps),
			maps: maps.map(fullPoolMap),
			type,
		};
	}
	// A rotation has no switch, note or options: only what is played stays.
	return {
		categories: [],
		maps: playedMaps({ categories, maps }).map((entry) => ({
			...entry,
			note: "",
			off: false,
			options: [],
		})),
		type,
	};
}

export interface UmcRead extends MultimodImport {
	/** Maps on hold: they come in switched off. */
	held: string[];
	/** Why the pool cannot be saved like this, in words; null when it can. */
	problem: string | null;
}

/** Read a umc_mapcycle.txt, and say what does not come in as it is written. */
export function readUmc(text: string): UmcRead {
	const { categories, dropped, maps } = poolFromUmc(text);
	const held: string[] = [];
	const left = [...dropped];
	const kept: MultimodImport["maps"] = [];
	for (const entry of maps) {
		if (!isPoolMap(entry.map)) {
			left.push(`${poolEntryLabel(entry)}, not a map name`);
			continue;
		}
		const hold = !entry.off && heldMap(entry.map) !== null;
		if (hold) {
			held.push(poolEntryLabel(entry));
		}
		kept.push(hold ? { ...entry, off: true } : entry);
	}
	const problem =
		multimodProblem(categories, kept) ?? poolMapsProblem(kept, {});
	return {
		categories,
		dropped: left,
		held,
		maps: kept,
		problem: problem ? `${problem}.` : null,
	};
}

/**
 * The pool with the categories of a file in place of its own. Maps without a
 * category stay: the file cannot hold them. So do missions switched off.
 */
export function importUmc(
	{ maps }: PoolContent,
	read: Pick<UmcRead, "categories" | "maps">
): PoolContent {
	const before = new Map(maps.map((entry) => [poolEntryKey(entry), entry]));
	return {
		categories: read.categories,
		maps: [
			...read.maps.map((entry) => ({
				...entry,
				offMissions: before.get(poolEntryKey(entry))?.offMissions ?? [],
			})),
			...maps.filter((entry) => !entry.group),
		],
	};
}

export interface CategoryRows {
	/** Null: the maps without a category. */
	category: PoolCategory | null;
	/** Every map of it, in order. */
	maps: PoolMap[];
	/** Those that pass the search. */
	shown: PoolMap[];
}

/**
 * The categories in order with their maps, then the maps without one. A search
 * finds maps by name or by what players see, and whole categories by name.
 */
export function categoryRows(
	{ categories, maps }: PoolContent,
	search: string
): CategoryRows[] {
	const query = search.trim().toLowerCase();
	const byGroup = new Map<string, PoolMap[]>(
		categories.map(({ name }) => [name, []])
	);
	const loose: PoolMap[] = [];
	for (const entry of maps) {
		(byGroup.get(entry.group) ?? loose).push(entry);
	}
	const found = ({ map, note, options }: PoolMap) =>
		[map, note ?? "", ...(options ?? []).map(({ value }) => value)].some(
			(text) => text.toLowerCase().includes(query)
		);
	const rows = categories.map((category): CategoryRows => {
		const own = byGroup.get(category.name) ?? [];
		return {
			category,
			maps: own,
			shown: category.name.toLowerCase().includes(query)
				? own
				: own.filter(found),
		};
	});
	return [
		...rows.filter(
			({ category, shown }) =>
				shown.length > 0 || category?.name.toLowerCase().includes(query)
		),
		...(loose.some(found)
			? [{ category: null, maps: loose, shown: loose.filter(found) }]
			: []),
	];
}

const mapsInVote = (category: PoolCategory) =>
	category.options?.find(({ key }) => same(key, "maps_invote"))?.value;

/** "12 maps, 3 off, 2 in the vote": what a closed category says. */
export function categoryLine({ category, maps }: CategoryRows): string {
	const off = maps.filter((entry) => entry.off).length;
	const votes = category && mapsInVote(category);
	return [
		countLabel(maps.length, "map"),
		off > 0 ? `${off} off` : "",
		votes ? `${votes} in the vote` : "",
	]
		.filter(Boolean)
		.join(", ");
}

/** What a map has of its own, next to its name: its shown name and options. */
export function entryLine({ note, options }: PoolMap): string {
	const list = options ?? [];
	const display = list.find(({ key }) => same(key, "display"))?.value;
	const others = list.length - (display ? 1 : 0);
	return [
		display ? `Shown as ${display}` : "",
		others > 0 ? countLabel(others, "option") : "",
		note ? "Has a note" : "",
	]
		.filter(Boolean)
		.join(", ");
}
