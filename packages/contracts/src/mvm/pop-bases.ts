// The files a mission names with `#base`, merged into it as the game does
// (#919). Titan's servers only have the ones TF2 ships, so a mission with
// files of its own can be tested and sent in once those are part of it.
//
// The game merges by exact name and only fills in what is not there yet, one
// file after the other. A file can name more files, merged into it first.

import { type KvNode, parseKv } from "./keyvalues";
import { SHIPPED_BASES } from "./mission";

/** The text of each file at hand, by `baseName`. */
export type BaseFiles = ReadonlyMap<string, string>;

/** Where a template came from, when not from the mission itself. */
type Origins = Map<KvNode, "file" | "shipped">;

interface MergeState {
	bases: string[];
	files: BaseFiles;
	head: string[];
	mended: string[];
	merged: Set<string>;
	missing: Set<string>;
	origins: Origins;
}

export interface MergedBases {
	/** The `#base` files that stay: TF2's own and those not at hand. */
	bases: string[];
	/** The comments on top of the merged files. */
	head: string[];
	/** What was done, for the mission's maker. */
	mended: string[];
	/** Files that neither TF2 ships nor the maker chose. */
	missing: string[];
	nodes: KvNode[];
}

const FOLDERS = /^.*[\\/]/;
const WORD_BREAKS = /[\s,;|]+/;

/** A `#base` or file name without folders, as the game finds it. */
export const baseName = (name: string): string =>
	name.trim().replace(FOLDERS, "").toLowerCase();

export const isShippedBase = (name: string): boolean =>
	(SHIPPED_BASES as readonly string[]).includes(baseName(name));

const isTemplates = ({ key }: KvNode) => key.toLowerCase() === "templates";

const blockOf = (node: KvNode | undefined): KvNode[] =>
	node && Array.isArray(node.value) ? node.value : [];

/** Adds what `nodes` lacks of `base`. Says whether there was any. */
function fillIn(
	nodes: KvNode[],
	base: readonly KvNode[],
	origins: Origins
): boolean {
	let isChanged = false;
	for (const node of base) {
		const own = nodes.find(({ key }) => key === node.key);
		if (!own) {
			nodes.push(node);
			isChanged = true;
		} else if (
			Array.isArray(own.value) &&
			fillIn(own.value, blockOf(node), origins)
		) {
			isChanged = true;
			// No longer the robot TF2 ships, so it has to come along.
			if (origins.get(own) === "shipped") {
				origins.set(own, "file");
			}
		}
	}
	return isChanged;
}

/** What a file says, with the files it names, or null when not at hand. */
function openBase(
	name: string,
	state: MergeState,
	path: readonly string[]
): KvNode[] | null {
	const source = state.files.get(name);
	if (source === undefined) {
		return null;
	}
	const parsed = parseKv(source, { mend: true });
	if (!parsed.ok) {
		state.mended.push(`${name} could not be read: ${parsed.error}`);
		return null;
	}
	const { bases, head, nodes: roots } = parsed.file;
	const root = roots.find(({ value }) => Array.isArray(value));
	const nodes = blockOf(root);
	const isShipped = isShippedBase(name);
	for (const template of nodes.filter(isTemplates).flatMap(blockOf)) {
		state.origins.set(template, isShipped ? "shipped" : "file");
	}
	if (!(isShipped || state.merged.has(name))) {
		state.merged.add(name);
		state.head.push(...head, ...(root?.note?.above ?? []));
	}
	mergeInto(nodes, bases, state, [...path, name]);
	return nodes;
}

function mergeInto(
	nodes: KvNode[],
	bases: readonly string[],
	state: MergeState,
	path: readonly string[]
) {
	for (const written of bases) {
		const name = baseName(written);
		if (path.includes(name)) {
			continue;
		}
		const base = openBase(name, state, path);
		const isShipped = isShippedBase(name);
		if (base) {
			fillIn(nodes, base, state.origins);
		} else if (!isShipped) {
			state.missing.add(name);
		}
		const isNamed = state.bases.some((one) => baseName(one) === name);
		if ((isShipped || !base) && !isNamed) {
			state.bases.push(written);
		}
	}
}

/** Every word the values say, so any key that names a template counts. */
function wordsIn(nodes: readonly KvNode[]): string[] {
	return nodes.flatMap(({ value }) => {
		if (Array.isArray(value)) {
			return wordsIn(value);
		}
		const text = value.trim().toLowerCase();
		return [text, ...text.split(WORD_BREAKS)];
	});
}

/** The templates of `files` that the mission names, or that those name. */
function usedTemplates(
	own: readonly KvNode[],
	files: readonly KvNode[]
): Set<KvNode> {
	const byName = new Map<string, KvNode[]>();
	for (const template of files) {
		const name = template.key.toLowerCase();
		byName.set(name, [...(byName.get(name) ?? []), template]);
	}
	const used = new Set<KvNode>();
	let words = wordsIn(own);
	while (words.length > 0) {
		const found = [...new Set(words)]
			.flatMap((word) => byName.get(word) ?? [])
			.filter((template) => !used.has(template));
		for (const template of found) {
			used.add(template);
		}
		words = wordsIn(found);
	}
	return used;
}

/** Leaves out TF2's own templates and those nothing in the mission names. */
function trimTemplates(nodes: readonly KvNode[], state: MergeState): KvNode[] {
	const { origins } = state;
	const templates = nodes.filter(isTemplates).flatMap(blockOf);
	const files = templates.filter((one) => origins.get(one) === "file");
	const own = templates.filter((one) => !origins.has(one));
	const rest = nodes.filter((node) => !isTemplates(node));
	const used = usedTemplates([...rest, ...own], files);
	const names = [...state.merged].join(", ");
	const unused = files.length - used.size;
	if (names) {
		const left = `Left out because this mission does not use them: ${unused}.`;
		state.mended.push(
			`Templates added from ${names}: ${used.size}.${unused > 0 ? ` ${left}` : ""}`
		);
	}
	return nodes.map((node) =>
		isTemplates(node) && Array.isArray(node.value)
			? {
					...node,
					value: node.value.filter((one) => !origins.has(one) || used.has(one)),
				}
			: node
	);
}

/**
 * Merges the files at hand into the blocks of a mission. `files` needs TF2's
 * own too: where one of them has a robot of the same name, it goes first.
 * `nodes` is changed: hand over a fresh read.
 */
export function mergeBases(
	nodes: KvNode[],
	bases: readonly string[],
	files: BaseFiles = new Map()
): MergedBases {
	const others = bases.filter((base) => !isShippedBase(base)).map(baseName);
	if (!others.some((name) => files.has(name))) {
		const missing = [...new Set(others)];
		return { bases: [...bases], head: [], mended: [], missing, nodes };
	}
	const state: MergeState = {
		bases: [],
		files,
		head: [],
		mended: [],
		merged: new Set(),
		missing: new Set(),
		origins: new Map(),
	};
	mergeInto(nodes, bases, state, []);
	const trimmed = trimTemplates(nodes, state);
	return {
		bases: state.bases,
		head: state.head,
		mended: state.mended,
		missing: [...state.missing],
		nodes: trimmed,
	};
}

/**
 * The mission among several files chosen at once: the one no other file names.
 * Null when that leaves none, or more than one.
 */
export function pickMission(files: BaseFiles): string | null {
	const named = new Set<string>();
	for (const source of files.values()) {
		const parsed = parseKv(source, { mend: true });
		for (const base of parsed.ok ? parsed.file.bases : []) {
			named.add(baseName(base));
		}
	}
	const rest = [...files.keys()].filter((name) => !named.has(name));
	return rest.length === 1 ? (rest[0] ?? null) : null;
}
