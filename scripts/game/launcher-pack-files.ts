/**
 * Every file the game servers install from a list in `game/server` must be in
 * a live Titan Launcher pack too: a player whose downloads are off
 * (`cl_allowdownload 0`) gets files only from there. On 25 Dec 2026 the Core
 * pack lacked 781 skin files, and such players saw nobody where a player with
 * a skin stood (titantf/titan#2074).
 *
 * The lists are taken by pattern (`*files*.txt` and `*.sha256`), so a new one
 * fails here until `LIST_PACK` names its pack. Publish the pack first, then
 * push the list. Run by .github/workflows/launcher-packs.yml:
 *
 *   bun scripts/game/launcher-pack-files.ts
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { MODE_PACKS } from "../../apps/server/src/services/content/mode-packs";
import { ROOT } from "./plugin-deps";

const LIST_DIR = "game/server";
const LIST_NAME_RE = /files.*\.txt$|\.sha256$/u;
const SHA256_LINE_RE = /^(?<sha256>[0-9a-f]{64}) [ *](?<path>.+)$/u;
const GIT_SHA_RE = /^[0-9a-f]{40}$/u;
const API = "https://titan.tf/api/content/packs";
const TRIES = 3;
const SHOWN = 20;

/** The launcher pack that holds the files of each list. */
export const LIST_PACK: Readonly<Record<string, string>> = {
	"amplifier-files.txt": "core",
	"dances.sha256": "core",
	"fox-tail-files.txt": "core",
	"golden-files-cast.txt": "core",
	"golden-files.txt": "core",
	"ma-music-files.txt": "mode-mvm",
	"slender-files.txt": "mode-sf2",
	"taunt-files.txt": "core",
};

/** Known gaps, in no pack yet. Take one out when its files are published. */
export const KNOWN_GAPS: readonly { issue: string; paths: string }[] = [];

export interface ListedFile {
	/** Below `tf/`. */
	path: string;
	sha256?: string;
	size?: number;
}

export interface PackFile {
	path: string;
	sha256: string;
	size: number;
}

/**
 * The files of one list. Three formats, `#` starts a comment:
 * `<sha256>  <path>`, `<git blob SHA-1>\t<bytes>\t<path>`, and the music
 * list's five columns that end in `<git blob SHA-1>\t<path below sound/>`.
 */
export function parseList(name: string, text: string): ListedFile[] {
	const files: ListedFile[] = [];
	for (const raw of text.split("\n")) {
		const line = raw.trimEnd();
		if (line === "" || line.startsWith("#")) {
			continue;
		}
		const pinned = line.match(SHA256_LINE_RE)?.groups;
		if (pinned?.path) {
			files.push({ path: pinned.path, sha256: pinned.sha256 });
			continue;
		}
		const cells = line.split("\t");
		const [hash = "", bytes = "", path = ""] = cells;
		if (cells.length === 3 && GIT_SHA_RE.test(hash) && Number(bytes) > 0) {
			files.push({ path, size: Number(bytes) });
			continue;
		}
		if (cells.length === 5 && GIT_SHA_RE.test(cells[3] ?? "") && cells[4]) {
			files.push({ path: `sound/${cells[4]}` });
			continue;
		}
		throw new Error(`${name}: cannot read the line "${line}"`);
	}
	if (files.length === 0) {
		throw new Error(`${name}: no files in it`);
	}
	return files;
}

/** True for a file its author does not let us put in a pack. */
function isLeftOut(pack: string, path: string): boolean {
	const mode = MODE_PACKS.find((m) => m.key === pack);
	return (mode?.leaveOut ?? []).some((prefix) => path.startsWith(prefix));
}

/** What is wrong with the files of one list in the pack, one line each. */
export function problemsOf(
	pack: string,
	listed: readonly ListedFile[],
	held: readonly PackFile[],
	gaps = KNOWN_GAPS
): string[] {
	// The game finds a file whatever the case of its name.
	const byPath = new Map(held.map((file) => [file.path.toLowerCase(), file]));
	const problems: string[] = [];
	for (const file of listed) {
		const path = file.path.toLowerCase();
		if (
			isLeftOut(pack, path) ||
			gaps.some((gap) => path.startsWith(gap.paths))
		) {
			continue;
		}
		const found = byPath.get(path);
		if (!found) {
			problems.push(`${file.path}: not in ${pack}`);
		} else if (
			(file.size !== undefined && file.size !== found.size) ||
			(file.sha256 !== undefined && file.sha256 !== found.sha256)
		) {
			problems.push(`${file.path}: another version in ${pack}`);
		}
	}
	return problems;
}

/** The lists in `game/server`, by name. */
export const listNames = (): string[] =>
	readdirSync(join(ROOT, LIST_DIR))
		.filter((name) => LIST_NAME_RE.test(name))
		.sort();

export const readList = (name: string): ListedFile[] =>
	parseList(name, readFileSync(join(ROOT, LIST_DIR, name), "utf8"));

/** An answer of the site. A site that restarts gets a second chance. */
async function getJson<T>(url: string, attempt = 1): Promise<T> {
	try {
		const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
		if (!res.ok) {
			throw new Error(`${url}: the site answered ${res.status}`);
		}
		return (await res.json()) as T;
	} catch (error) {
		if (attempt === TRIES) {
			throw error;
		}
		await sleep(attempt * 20_000);
		return getJson(url, attempt + 1);
	}
}

/** The keys of every live pack that goes into TF2. */
export async function packKeys(): Promise<string[]> {
	const { packs } = await getJson<{ packs: { key: string }[] }>(API);
	return packs.map((pack) => pack.key);
}

/** The files of a live pack. */
export async function packFiles(pack: string): Promise<PackFile[]> {
	const { files } = await getJson<{ files: PackFile[] }>(
		`${API}/${pack}/manifest`
	);
	return files;
}

async function main(): Promise<void> {
	const lists = listNames();
	const packs = new Map<string, PackFile[]>();
	let failed = false;
	for (const name of lists) {
		const pack = LIST_PACK[name];
		if (!pack) {
			console.log(`::error::${name}: name its launcher pack in LIST_PACK`);
			failed = true;
			continue;
		}
		const held = packs.get(pack) ?? (await packFiles(pack));
		packs.set(pack, held);
		const listed = readList(name);
		const problems = problemsOf(pack, listed, held);
		console.log(`${name}: ${listed.length} files, ${problems.length} wrong`);
		for (const problem of problems.slice(0, SHOWN)) {
			console.log(`  ${problem}`);
		}
		if (problems.length > 0) {
			failed = true;
			console.log(
				`::error::${name}: ${problems.length} files are not right in the live launcher pack ${pack}. Publish the pack (#2074)`
			);
		}
	}
	process.exitCode = failed ? 1 : 0;
}

if (import.meta.main) {
	await main();
}
