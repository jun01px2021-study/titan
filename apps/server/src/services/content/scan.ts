// Filesystem scanner used by `scripts/build-content-manifest.ts`: walks a
// content root (the game's `tf/` folder) and hashes every file.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";

import {
	type ContentFileInput,
	contentUrl,
	isSafeContentPath,
	sortFiles,
	toManifestPath,
} from "./manifest";

/** Junk that never ships to players. */
const IGNORED_NAMES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);
const IGNORED_SUFFIXES = [".bak", ".tmp", ".swp", ".bz2"];

export async function sha256File(path: string): Promise<string> {
	const hash = createHash("sha256");
	for await (const chunk of createReadStream(path)) {
		hash.update(chunk as Buffer);
	}
	return hash.digest("hex");
}

const LFS_POINTER = "version https://git-lfs.github.com/spec/";
/** A pointer is always smaller than this (the Git LFS specification). */
const LFS_POINTER_BYTES = 1024;

/**
 * Throws for a Git LFS pointer: the small text that stands for a large file
 * nobody fetched. One went out as a map, and TF2 dropped every player who had
 * the pack from that map (titantf/titan#2286).
 */
async function assertFetched(full: string, path: string, size: number) {
	if (size >= LFS_POINTER_BYTES) {
		return;
	}
	const text = await readFile(full, "latin1");
	if (text.startsWith(LFS_POINTER)) {
		throw new Error(
			`${path} is a Git LFS pointer, not the file itself: run git lfs pull first`
		);
	}
}

export const isIgnored = (name: string) =>
	name.startsWith(".") ||
	IGNORED_NAMES.has(name) ||
	IGNORED_SUFFIXES.some((suffix) => name.toLowerCase().endsWith(suffix));

interface WalkEntry {
	kind: "file" | "symlink";
	path: string;
}

async function* walk(dir: string): AsyncGenerator<WalkEntry> {
	let entries: import("node:fs").Dirent[];
	try {
		entries = await readdir(dir, { withFileTypes: true });
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") {
			return;
		}
		throw error;
	}
	for (const entry of entries) {
		if (isIgnored(entry.name)) {
			continue;
		}
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			yield* walk(full);
		} else if (entry.isFile()) {
			yield { kind: "file", path: full };
		} else if (entry.isSymbolicLink()) {
			// Not followed (could point outside the root); reported instead.
			yield { kind: "symlink", path: full };
		}
	}
}

export interface ScanOptions {
	/** CDN / FastDL base URL; file URLs are `${baseUrl}/${path}`. */
	baseUrl: string;
	/** Hashing parallelism. */
	concurrency?: number;
	/** Sub-directories of `root` to include (e.g. `materials`, `models`). */
	dirs: readonly string[];
	/** Skip manifest paths matching this pattern. */
	exclude?: RegExp;
	/** Include only manifest paths matching this pattern. */
	include?: RegExp;
	root: string;
	/** Lower-cased manifest paths another pack of the same run holds. */
	skip?: ReadonlySet<string>;
}

export interface ScanResult {
	files: ContentFileInput[];
	/** Paths skipped because they are not portable / safe. */
	skipped: string[];
	/** Symbolic links skipped (not followed). */
	symlinks: string[];
}

const DEFAULT_CONCURRENCY = 8;
const MAX_CONCURRENCY = 32;

const CONCURRENCY_RE = /^\d+$/;

/** CLI `--concurrency`: an integer in 1..32, else an error (never NaN). */
export function parseConcurrency(raw: string | undefined): number {
	if (raw === undefined) {
		return DEFAULT_CONCURRENCY;
	}
	const value = Number(raw);
	if (!(CONCURRENCY_RE.test(raw) && value >= 1 && value <= MAX_CONCURRENCY)) {
		throw new Error(
			`Invalid --concurrency "${raw}" (expected 1-${MAX_CONCURRENCY})`
		);
	}
	return value;
}

/** CLI `--include` / `--exclude`: compile a regex pattern, or undefined when omitted. */
export function parseFilterPattern(
	raw: string | undefined,
	flag: string
): RegExp | undefined {
	if (raw === undefined) {
		return undefined;
	}
	try {
		return new RegExp(raw, "iu");
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		throw new Error(`Invalid ${flag} pattern "${raw}": ${detail}`, {
			cause: error,
		});
	}
}

/** Hashing parallelism: an integer in 1..32 (anything else → default). */
export function normalizeConcurrency(value: number | undefined): number {
	if (value === undefined || !Number.isInteger(value)) {
		return DEFAULT_CONCURRENCY;
	}
	return Math.max(1, Math.min(value, MAX_CONCURRENCY));
}

/** Hashes every file under `root/<dir>` for each dir; paths are relative to `root`. */
export async function scanContent(options: ScanOptions): Promise<ScanResult> {
	const paths: string[] = [];
	const skipped: string[] = [];
	const symlinks: string[] = [];
	for (const dir of options.dirs) {
		// biome-ignore lint/performance/noAwaitInLoops: sequential by design
		for await (const entry of walk(join(options.root, dir))) {
			const path = toManifestPath(
				relative(options.root, entry.path).split(sep).join("/")
			);
			if (options.include && !options.include.test(path)) {
				continue;
			}
			if (
				options.exclude?.test(path) ||
				options.skip?.has(path.toLowerCase())
			) {
				continue;
			}
			if (entry.kind === "symlink") {
				symlinks.push(path);
			} else if (isSafeContentPath(path)) {
				paths.push(path);
			} else {
				skipped.push(path);
			}
		}
	}

	const files = await hashPaths(options, paths);
	return { files, skipped, symlinks };
}

/**
 * Hashes `root/<path>` for each manifest path, `concurrency` at a time;
 * `sources` reads some of them from another path under `root`.
 */
async function hashPaths(
	options: Pick<ScanOptions, "baseUrl" | "concurrency" | "root">,
	paths: readonly string[],
	sources: ReadonlyMap<string, string> = new Map()
): Promise<ContentFileInput[]> {
	const files: ContentFileInput[] = [];
	const queue = [...paths];
	const worker = async () => {
		for (let path = queue.shift(); path; path = queue.shift()) {
			const source = sources.get(path) ?? path;
			const full = join(options.root, ...source.split("/"));
			// biome-ignore lint/performance/noAwaitInLoops: sequential by design
			const [info, sha256] = await Promise.all([stat(full), sha256File(full)]);
			await assertFetched(full, path, info.size);
			files.push({
				path,
				sha256,
				size: info.size,
				url: contentUrl(options.baseUrl, path, sha256),
			});
		}
	};
	const workers = normalizeConcurrency(options.concurrency);
	await Promise.all(Array.from({ length: workers }, worker));
	return sortFiles(files);
}

async function listDir(
	dir: string,
	cache: Map<string, string[]>
): Promise<string[]> {
	const cached = cache.get(dir);
	if (cached) {
		return cached;
	}
	const names = await readdir(dir).catch(() => [] as string[]);
	cache.set(dir, names);
	return names;
}

/**
 * The on-disk spelling of a manifest path under `root`, or null. Each folder
 * and file name matches exactly first, then ignoring case: configs don't
 * always match the case of the files, and FastDL hosts are case-sensitive.
 * A disk can hold a folder in two spellings, so each one is tried.
 */
export function resolvePathCase(
	root: string,
	path: string,
	cache: Map<string, string[]> = new Map()
): Promise<string | null> {
	const segments = path.split("/");
	const search = async (found: readonly string[]): Promise<string | null> => {
		const segment = segments[found.length];
		if (segment === undefined) {
			const info = await stat(join(root, ...found)).catch(() => null);
			return info?.isFile() ? found.join("/") : null;
		}
		const lower = segment.toLowerCase();
		const names = (await listDir(join(root, ...found), cache))
			.filter((name) => name.toLowerCase() === lower && !isIgnored(name))
			.sort((a, b) => Number(b === segment) - Number(a === segment));
		for (const name of names) {
			// biome-ignore lint/performance/noAwaitInLoops: first match wins
			const match = await search([...found, name]);
			if (match !== null) {
				return match;
			}
		}
		return null;
	};
	return search([]);
}

/** A file under a content root: its manifest path, and where it is on disk. */
export interface FoundFile {
	path: string;
	/** Path under the root: `path`, or `custom/<folder>/<path>`. */
	source: string;
}

/** Finds files the way the game does. Folder listings are read once. */
export interface ContentLookup {
	/** `root/<path>`, else `root/custom/<folder>/<path>` (folders in name order). */
	find: (path: string) => Promise<FoundFile | null>;
	/** Manifest paths whose folders and name match `segments`, one by one. */
	match: (segments: readonly RegExp[]) => Promise<string[]>;
}

export function createContentLookup(root: string): ContentLookup {
	const cache = new Map<string, string[]>();
	const bases = async () => {
		const custom = await listDir(join(root, "custom"), cache);
		const folders = custom.filter((folder) => !isIgnored(folder)).sort();
		return ["", ...folders.map((folder) => `custom/${folder}/`)];
	};
	return {
		find: async (path) => {
			for (const base of await bases()) {
				// biome-ignore lint/performance/noAwaitInLoops: first match wins
				const found = await resolvePathCase(join(root, base), path, cache);
				if (found !== null) {
					return { path: found, source: `${base}${found}` };
				}
			}
			return null;
		},
		match: async (segments) => {
			const paths = new Set<string>();
			for (const base of await bases()) {
				let found = [""];
				for (const segment of segments) {
					// biome-ignore lint/performance/noAwaitInLoops: each folder depends on the last
					const names = await Promise.all(
						found.map((dir) => listDir(join(root, base, dir), cache))
					);
					found = found.flatMap((dir, i) =>
						(names[i] ?? [])
							.filter((name) => segment.test(name) && !isIgnored(name))
							.map((name) => (dir ? `${dir}/${name}` : name))
					);
				}
				for (const path of found) {
					paths.add(path);
				}
			}
			return [...paths];
		},
	};
}

export interface ListedScanOptions
	extends Pick<ScanOptions, "baseUrl" | "concurrency" | "root"> {
	/** Files to hash; an `optional` one is left out quietly when absent. */
	files: readonly { optional: boolean; path: string }[];
	/** Shared lookup of `root`, when the caller already has one. */
	lookup?: ContentLookup;
}

export interface ListedScanResult {
	files: ContentFileInput[];
	/** Listed files that are not under the root or its custom folders. */
	missing: string[];
	/** Listed paths that are not portable / safe. */
	skipped: string[];
}

/**
 * Hashes a list of files under `root` or its `custom/*` folders (each once,
 * in its on-disk case).
 */
export async function scanListedFiles(
	options: ListedScanOptions
): Promise<ListedScanResult> {
	const lookup = options.lookup ?? createContentLookup(options.root);
	const paths = new Map<string, string>();
	const sources = new Map<string, string>();
	const missing: string[] = [];
	const skipped: string[] = [];
	for (const entry of options.files) {
		if (!isSafeContentPath(entry.path)) {
			skipped.push(entry.path);
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: shares the folder cache
		const found = await lookup.find(entry.path);
		if (found === null) {
			if (!entry.optional) {
				missing.push(entry.path);
			}
		} else if (!isSafeContentPath(found.path)) {
			skipped.push(found.path);
		} else if (!paths.has(found.path.toLowerCase())) {
			paths.set(found.path.toLowerCase(), found.path);
			sources.set(found.path, found.source);
		}
	}
	const files = await hashPaths(options, [...paths.values()], sources);
	return { files, missing, skipped };
}
