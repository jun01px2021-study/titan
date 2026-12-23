/**
 * Writes game/custom/mvm/mission-assets.txt (titantf/titan#805): every file the played
 * MvM missions name (scripts/game/mvm-assets.ts) and where players get it.
 *
 *   bun scripts/game/mvm-assets-gen.ts --stock <tf2>/tf --stock <tf2>/hl2 \
 *     --published core.json --published mode-mvm.json [--pak paks.tsv] [--write]
 *
 * --stock      a folder with TF2's *_dir.vpk files (repeatable)
 * --published  a live pack manifest, /api/content/packs/<key>/manifest (repeatable)
 * --pak        `<map>\t<path>` lines: the files packed inside each map's bsp
 * --write      write the list; without it, print the counts and the missing files
 * --fetch <dir> instead: put the files of mode-mvm-additions.txt below <dir> (the
 *              mode-mvm content folder's tf/), each checked against its blob hash
 *
 * A file comes from the first of: stock, core, mode-mvm, potato-memes
 * (potato-memes/content.txt), the bsp of every map whose missions name it,
 * mode-mvm-additions.txt (fastdl). Anything else is `missing: <why>`,
 * keeping the why already in the list.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

import { parseVpkDirectory } from "../../apps/server/src/services/content/source-formats";
import { mapOfPopfile, readMaps } from "./gen-missions";
import {
	ADDITIONS_PATH,
	type Addition,
	ASSETS_PATH,
	allMissionAssets,
	isMissing,
	readAdditions,
	readAssetRows,
} from "./mvm-assets";

const ROOT = join(import.meta.dir, "..", "..");
const MEMES_CONTENT = "game/custom/mvm/potato-memes/content.txt";
const VPK_DIRECTORY = /_dir\.vpk$/iu;
const NEWLINE = /\r?\n/u;
const RELEASE = "release:";

const HEADER = `# Files the played MvM missions name (titantf/titan#805): wave bar icons (ClassIcon), warning sounds and
# models, through the templates they use and the files they #base. One per line: <path below tf/>\t<where>.
#   stock          TF2 itself
#   core, mode-mvm the published launcher packs (and their FastDL copies)
#   potato-memes   potato-memes/content.txt, on FastDL for the maps that use it
#   map            packed inside the bsp of every map whose missions name it
#   fastdl         mode-mvm-additions.txt: on FastDL, in mode-mvm from its next build
#   missing: <why> no known source; the mission shows a blank icon or plays no sound there
# Written by scripts/game/mvm-assets-gen.ts; scripts/game/mvm-assets.test.ts fails when a mission names a file
# this list lacks.
`;

const { values } = parseArgs({
	options: {
		fetch: { type: "string" },
		pak: { multiple: true, type: "string" },
		published: { multiple: true, type: "string" },
		stock: { multiple: true, type: "string" },
		write: { type: "boolean" },
	},
});

const gitBlob = (data: Uint8Array) =>
	createHash("sha1").update(`blob ${data.length}\0`).update(data).digest("hex");

async function readSource(add: Addition): Promise<Uint8Array> {
	const path = add.sourcePath.split("/").map(encodeURIComponent).join("/");
	// release:<tag>: an asset of that titantf/titan release (game files stay out of git).
	const [repo, commit] = add.source.split("@");
	const url = add.source.startsWith(RELEASE)
		? `https://github.com/titantf/titan/releases/download/${add.source.slice(RELEASE.length)}/${path}`
		: `https://raw.githubusercontent.com/${repo}/${commit}/${path}`;
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`${url}: HTTP ${response.status}`);
	}
	return new Uint8Array(await response.arrayBuffer());
}

/** --fetch: every file of mode-mvm-additions.txt into `dir`, hash checked. */
async function fetchAdditions(dir: string): Promise<void> {
	const additions = readAdditions(
		readFileSync(join(ROOT, ADDITIONS_PATH), "utf8")
	);
	for (const add of additions) {
		const data = await readSource(add);
		if (gitBlob(data) !== add.sha) {
			throw new Error(`${add.path}: blob hash differs from ${add.sha}`);
		}
		mkdirSync(dirname(join(dir, add.path)), { recursive: true });
		writeFileSync(join(dir, add.path), data);
	}
	console.log(`${additions.length} files in ${dir}`);
}

if (values.fetch) {
	await fetchAdditions(values.fetch);
	process.exit(0);
}

const stock = new Set<string>();
for (const dir of values.stock ?? []) {
	for (const name of readdirSync(dir).filter((n) => VPK_DIRECTORY.test(n))) {
		for (const path of parseVpkDirectory(readFileSync(join(dir, name)))) {
			stock.add(path.toLowerCase());
		}
	}
}
const packs = new Map<string, Set<string>>();
for (const file of values.published ?? []) {
	const pack = JSON.parse(readFileSync(file, "utf8")) as {
		files: { path: string }[];
		key: string;
	};
	packs.set(pack.key, new Set(pack.files.map((f) => f.path.toLowerCase())));
}
const paks = new Map<string, Set<string>>();
/** potato-memes/content.txt: `<map> <blob> <bytes> <source> <path>`, per map. */
const memes = new Map<string, Set<string>>();
for (const line of readFileSync(join(ROOT, MEMES_CONTENT), "utf8").split(
	NEWLINE
)) {
	const [map = "", , , , path = ""] = line.split("\t");
	if (map && path && !line.startsWith("#")) {
		const files = memes.get(map.toLowerCase()) ?? new Set<string>();
		files.add(path.toLowerCase());
		memes.set(map.toLowerCase(), files);
	}
}
for (const file of values.pak ?? []) {
	for (const line of readFileSync(file, "utf8").split(NEWLINE)) {
		const [map = "", path = ""] = line.split("\t");
		if (map && path) {
			const files = paks.get(map.toLowerCase()) ?? new Set<string>();
			files.add(path.toLowerCase());
			paks.set(map.toLowerCase(), files);
		}
	}
}
const additions = new Set(
	readAdditions(readFileSync(join(ROOT, ADDITIONS_PATH), "utf8")).map((a) =>
		a.path.toLowerCase()
	)
);
const previous = new Map(
	readAssetRows(readFileSync(join(ROOT, ASSETS_PATH), "utf8")).map((row) => [
		row.path,
		row.where,
	])
);
const maps = readMaps(ROOT);

function where(path: string, missions: ReadonlySet<string>): string {
	if (stock.has(path)) {
		return "stock";
	}
	for (const key of ["core", "mode-mvm"]) {
		if (packs.get(key)?.has(path)) {
			return key;
		}
	}
	const inEveryMap = (files: Map<string, Set<string>>) =>
		[...missions].every((mission) => {
			const map = mapOfPopfile(maps, mission)?.toLowerCase() ?? "";
			return files.get(map)?.has(path) ?? false;
		});
	if (inEveryMap(memes)) {
		return "potato-memes";
	}
	if (inEveryMap(paks)) {
		return "map";
	}
	if (additions.has(path)) {
		return "fastdl";
	}
	const before = previous.get(path);
	return before && isMissing(before)
		? before
		: "missing: not in TF2, a pack, the map or a known source";
}

const assets = allMissionAssets(ROOT);
const rows = [...assets.keys()].sort().map((path) => ({
	missions: assets.get(path) ?? new Set<string>(),
	path,
	where: where(path, assets.get(path) ?? new Set()),
}));
const counts = new Map<string, number>();
for (const row of rows) {
	const key = isMissing(row.where) ? "missing" : row.where;
	counts.set(key, (counts.get(key) ?? 0) + 1);
}
console.log(`${rows.length} files:`, Object.fromEntries(counts));
if (values.write) {
	const body = rows.map((row) => `${row.path}\t${row.where}`).join("\n");
	writeFileSync(join(ROOT, ASSETS_PATH), `${HEADER}${body}\n`);
} else {
	for (const row of rows.filter((r) => isMissing(r.where))) {
		console.log(`${row.path}\t${[...row.missions].join(",")}`);
	}
}
