// File side of the mode packs: reads the plugins and configs a definition
// (mode-packs.ts) names, the stock file lists and the published manifests,
// and returns the files the pack must hold.
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

import type { ContentFileInput } from "./manifest";
import { type ResolvedAssets, resolveAssets } from "./mode-assets";
import type { ModePack } from "./mode-packs";
import {
	createContentLookup,
	isIgnored,
	scanContent,
	scanListedFiles,
} from "./scan";
import {
	extractAssetRefs,
	extractPluginRefs,
	parseMapConfigPlugins,
} from "./source-assets";
import { parseVpkDirectory, readSmxStrings } from "./source-formats";

const VPK_DIRECTORY_RE = /_dir\.vpk$/iu;
const SMX_RE = /\.smx$/iu;
const PLUGIN_SOURCE_RE = /\.(?:sp|inc)$/iu;
/** Where a mode's `sources` live in this repo, for reports. */
const PLUGIN_SOURCES_DIR = "game/server/plugins/";

/** Every file of the stock game: the listings of `*_dir.vpk` in `dirs`. */
export async function readStockPaths(
	dirs: readonly string[]
): Promise<Set<string>> {
	const stock = new Set<string>();
	for (const dir of dirs) {
		// biome-ignore lint/performance/noAwaitInLoops: sequential by design
		const names = await readdir(dir);
		const archives = names.filter((name) => VPK_DIRECTORY_RE.test(name));
		if (archives.length === 0) {
			throw new Error(`No *_dir.vpk in ${dir}`);
		}
		for (const name of archives) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential by design
			for (const path of parseVpkDirectory(await readFile(join(dir, name)))) {
				stock.add(path.toLowerCase());
			}
		}
	}
	return stock;
}

/** File lists by pack key. */
export type PackFiles = Map<string, readonly ContentFileInput[]>;

/**
 * Pack manifests in a JSON file: one manifest as served by
 * `/api/content/packs/<key>/manifest`, or the array that `--out` writes.
 */
export async function readManifestFile(path: string): Promise<PackFiles> {
	const json: unknown = JSON.parse(await readFile(path, "utf8"));
	const packs: PackFiles = new Map();
	for (const pack of Array.isArray(json) ? json : [json]) {
		if (!(typeof pack?.key === "string" && Array.isArray(pack.files))) {
			throw new Error(`${path}: not a content pack manifest`);
		}
		packs.set(pack.key, pack.files);
	}
	return packs;
}

/** Null when there is no such file. */
async function readOptional(path: string): Promise<Buffer | null> {
	try {
		return await readFile(path);
	} catch (error) {
		const { code } = error as NodeJS.ErrnoException;
		if (code === "ENOENT" || code === "EISDIR") {
			return null;
		}
		throw error;
	}
}

/** A config path, or every file below it when it ends in `/`. */
async function listConfigs(root: string, config: string): Promise<string[]> {
	if (!config.endsWith("/")) {
		return [config];
	}
	const entries = await readdir(join(root, config), {
		recursive: true,
		withFileTypes: true,
	}).catch(() => []);
	const files = entries.flatMap((entry) =>
		entry.isFile() && !isIgnored(entry.name)
			? [
					relative(root, join(entry.parentPath, entry.name))
						.split(sep)
						.join("/"),
				]
			: []
	);
	return files.length > 0 ? files.sort() : [config];
}

export interface ModeReferences {
	/** Plugins and configs the definition needs that are not there. */
	missingSources: string[];
	/** Asset path or wildcard → the plugin or config that names it. */
	refs: Map<string, string>;
}

/** The `.sp` and `.inc` files of a `sources` entry, else the entry itself. */
async function listSources(dir: string, source: string): Promise<string[]> {
	const listed = await listConfigs(dir, source);
	const files = listed.filter((path) => PLUGIN_SOURCE_RE.test(path));
	return files.length > 0 ? files : [source];
}

/**
 * Asset references in a mode's plugin sources (`sources`, under `dir`), each
 * with the source file that names it, and the sources that are not there.
 */
async function readSourceRefs(
	mode: ModePack,
	dir: string | undefined
): Promise<{ missing: string[]; refs: [string, string][] }> {
	const entries = [...(mode.sources ?? [])];
	const lists = dir
		? await Promise.all(entries.map((entry) => listSources(dir, entry)))
		: [entries];
	const missing: string[] = [];
	const refs: [string, string][] = [];
	for (const path of lists.flat()) {
		const from = `${PLUGIN_SOURCES_DIR}${path}`;
		// biome-ignore lint/performance/noAwaitInLoops: sequential by design
		const data = dir ? await readOptional(join(dir, path)) : null;
		if (data) {
			for (const ref of extractAssetRefs(data.toString("utf8"))) {
				refs.push([ref, from]);
			}
		} else {
			missing.push(from);
		}
	}
	return { missing, refs };
}

/** The assets that a mode's plugins, configs and plugin sources name. */
export async function readModeReferences(
	mode: ModePack,
	dirs: { mapConfigs: string; pluginSources?: string; sourcemod: string }
): Promise<ModeReferences> {
	const refs = new Map<string, string>();
	const missingSources: string[] = [];
	const plugins = new Set(mode.plugins);
	for (const name of mode.mapConfigs) {
		// biome-ignore lint/performance/noAwaitInLoops: sequential by design
		const text = await readFile(join(dirs.mapConfigs, name), "utf8");
		for (const plugin of parseMapConfigPlugins(text)) {
			plugins.add(plugin);
		}
	}
	const configs = await Promise.all(
		mode.configs.map((config) => listConfigs(dirs.sourcemod, config))
	);
	for (const path of [...plugins, ...configs.flat()]) {
		// biome-ignore lint/performance/noAwaitInLoops: sequential by design
		const data = await readOptional(join(dirs.sourcemod, path));
		if (!data) {
			missingSources.push(path);
			continue;
		}
		const named = SMX_RE.test(path)
			? extractPluginRefs(readSmxStrings(data))
			: extractAssetRefs(data.toString("utf8"));
		for (const ref of named) {
			if (!refs.has(ref)) {
				refs.set(ref, path);
			}
		}
	}
	const sources = await readSourceRefs(mode, dirs.pluginSources);
	missingSources.push(...sources.missing);
	for (const [ref, from] of sources.refs) {
		if (!refs.has(ref)) {
			refs.set(ref, from);
		}
	}
	return { missingSources, refs };
}

export interface ModeBuildOptions {
	baseUrl: string;
	concurrency?: number;
	/** Maps and assets to leave out. */
	exclude?: RegExp;
	/** The hub's map configs (`game/custom/hub/map-cfg`). */
	mapConfigs: string;
	/**
	 * This repo's plugin sources (`game/server/plugins`), for modes with
	 * `sources`; without it those are reported as missing.
	 */
	pluginSources?: string;
	/** Live file lists: the packs to leave out, and the pack itself. */
	published: ReadonlyMap<string, readonly ContentFileInput[]>;
	root: string;
	sourcemod: string;
	stock: ReadonlySet<string>;
}

export interface ModeBuild extends Omit<ResolvedAssets, "files"> {
	/** Models, materials, sounds and particles. */
	assets: ContentFileInput[];
	/** Assets of 0 bytes (a broken copy of the content root), left out. */
	empty: string[];
	/** Published maps that are not under the root, kept as they are. */
	keptMaps: ContentFileInput[];
	/** Maps under the root. */
	maps: ContentFileInput[];
	missingSources: string[];
	/** Assets whose names are not portable / safe. */
	unsafe: string[];
}

/** Lower-cased paths of the packs a mode leaves out. */
function excludedPaths(
	mode: ModePack,
	published: ModeBuildOptions["published"]
): Set<string> {
	const paths = new Set<string>();
	for (const key of mode.excludePacks) {
		const files = published.get(key);
		if (!files) {
			throw new Error(`${mode.key}: needs the file list of the ${key} pack`);
		}
		for (const file of files) {
			paths.add(file.path.toLowerCase());
		}
	}
	return paths;
}

/**
 * The maps of a mode: those under the root, and every published one that is
 * not there, so a root with a few new maps never drops the others.
 */
async function modeMaps(mode: ModePack, options: ModeBuildOptions) {
	const { files } = await scanContent({
		baseUrl: options.baseUrl,
		concurrency: options.concurrency,
		dirs: ["maps"],
		exclude: options.exclude,
		include: new RegExp(
			`^maps/(?:${mode.mapPrefixes.join("|")})[^/]*\\.bsp$`,
			"iu"
		),
		root: options.root,
	});
	const fresh = new Set(files.map((file) => file.path.toLowerCase()));
	const kept = (options.published.get(mode.key) ?? []).filter((file) => {
		const path = file.path.toLowerCase();
		return (
			path.startsWith("maps/") &&
			!(fresh.has(path) || options.exclude?.test(file.path))
		);
	});
	if (files.length + kept.length === 0) {
		throw new Error(
			`${mode.key}: no maps under ${options.root} and none published`
		);
	}
	return { keptMaps: kept, maps: files };
}

/** Finds and hashes everything a mode pack must hold. */
export async function buildModeFiles(
	mode: ModePack,
	options: ModeBuildOptions
): Promise<ModeBuild> {
	const excluded = excludedPaths(mode, options.published);
	const { missingSources, refs } = await readModeReferences(mode, options);
	const lookup = createContentLookup(options.root);
	const { files, ...resolved } = await resolveAssets(refs, {
		excluded,
		lookup,
		read: (source) => readFile(join(options.root, source)),
		stock: options.stock,
	});
	const { files: found, skipped } = await scanListedFiles({
		baseUrl: options.baseUrl,
		concurrency: options.concurrency,
		files: files
			.filter((path) => !options.exclude?.test(path))
			.map((path) => ({ optional: false, path })),
		lookup,
		root: options.root,
	});
	const maps = await modeMaps(mode, options);
	return {
		...resolved,
		...maps,
		assets: found.filter((file) => file.size > 0),
		empty: found.filter((file) => file.size === 0).map((file) => file.path),
		missingSources,
		unsafe: skipped,
	};
}
