/**
 * FastDL copies of the Workshop maps in the Multi-Mod rotation (titantf/titan#724).
 *
 * A player who joins while a Workshop map runs gets it from the Steam
 * Workshop. When that download fails, the game asks the server's
 * `sv_downloadurl` (https://fastdl.titan.tf/tf/) for
 * `maps/workshop/<name>.ugc<id>.bsp`, and with no file there the player is
 * dropped with "Missing map maps/workshop/<name>.ugc<id>.bsp, disconnecting".
 * This script lays out every Workshop map of the Hub's UMC map cycle
 * (game/custom/hub/umc_mapcycle.txt, the same entries titan-mapfetch reads)
 * under those names, so fastdl-sync.ts can publish them:
 *
 *   bun scripts/game/fastdl-workshop.ts <workshop dir> <out tf dir> [--cycle <file>]
 *   bun scripts/game/fastdl-sync.ts <out tf dir> --only maps           (plan)
 *   bun scripts/game/fastdl-sync.ts <out tf dir> --only maps --apply   (upload)
 *
 *   <workshop dir>  the game server's steamapps/workshop/content/440, or a
 *                   copy of it: one folder per Workshop id with the map's .bsp
 *   <out tf dir>    a new, empty folder; the maps are hard links (or copies)
 *                   in <out>/maps/workshop/
 *
 * Never pass --delete to fastdl-sync.ts with this folder: it holds only the
 * Workshop maps, so every other map would count as gone. A Workshop map that
 * is not in the folder yet is listed with the steamcmd line that fetches it.
 * When the author updates a map under the same file name, fastdl-sync.ts shows
 * it as "changed": replace it with --overwrite and purge the printed address.
 * Exit 0: done; 2: usage or a bad cycle.
 */
import {
	copyFileSync,
	existsSync,
	linkSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	statSync,
} from "node:fs";
import { join } from "node:path";

const WORKSHOP_ENTRY = /"workshop_(\d{1,20})"\s*\{[^{}]*\}/gu;
const COMMENT = /\/\/.*$/u;
const BSP = /^([A-Za-z0-9_][A-Za-z0-9_.-]{0,62})\.bsp$/u;
const GAME = join(import.meta.dir, "..", "..", "game");

/** Workshop ids of the live (not commented out) cycle entries, once each. */
export function workshopIds(cycle: string): string[] {
	const text = cycle
		.replaceAll("\r\n", "\n")
		.split("\n")
		.map((line) => line.replace(COMMENT, ""))
		.join("\n");
	const ids = [...text.matchAll(WORKSHOP_ENTRY)].map((m) => m[1] ?? "");
	return [...new Set(ids)];
}

/** The .bsp files directly in a folder; none when the folder is missing. */
function mapsIn(dir: string): string[] {
	if (!existsSync(dir)) {
		return [];
	}
	return readdirSync(dir).filter(
		(name) => BSP.test(name) && statSync(join(dir, name)).isFile()
	);
}

export interface Found {
	id: string;
	/** Its path under the tf folder, as the game asks FastDL for it. */
	rel: string;
	/** The map file in the Workshop folder. */
	src: string;
}

export interface Layout {
	found: Found[];
	/** Ids with no folder, or with no single .bsp in it. */
	missing: string[];
}

/** Where each Workshop map is and the name FastDL must serve it under. */
export function layout(workshopDir: string, ids: string[]): Layout {
	const found: Found[] = [];
	const missing: string[] = [];
	for (const id of ids) {
		const dir = join(workshopDir, id);
		const maps = mapsIn(dir);
		const only = maps.length === 1 ? maps[0] : undefined;
		const name = only ? BSP.exec(only)?.[1] : undefined;
		if (name) {
			found.push({
				id,
				src: join(dir, `${name}.bsp`),
				rel: `maps/workshop/${name}.ugc${id}.bsp`,
			});
		} else {
			missing.push(id);
		}
	}
	return { found, missing };
}

function place(src: string, dest: string): void {
	if (existsSync(dest)) {
		return;
	}
	try {
		linkSync(src, dest);
	} catch {
		copyFileSync(src, dest);
	}
}

function usage(message: string): never {
	console.error(`fastdl-workshop: ${message}`);
	console.error(
		"usage: bun scripts/game/fastdl-workshop.ts <workshop dir> <out tf dir> [--cycle <file>]"
	);
	process.exit(2);
}

function main(argv: string[]): number {
	let cyclePath = join(GAME, "custom", "hub", "umc_mapcycle.txt");
	const rest: string[] = [];
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i] as string;
		if (arg === "--cycle") {
			i += 1;
			cyclePath = argv[i] ?? usage("--cycle needs a file");
		} else if (arg.startsWith("--")) {
			usage(`unknown option ${arg}`);
		} else {
			rest.push(arg);
		}
	}
	const [workshopDir, outDir] = rest;
	if (!(workshopDir && outDir) || rest.length > 2) {
		usage("give the Workshop folder and the output tf folder");
	}
	const ids = workshopIds(readFileSync(cyclePath, "utf8"));
	if (ids.length === 0) {
		usage(`no Workshop entries in ${cyclePath}`);
	}
	const { found, missing } = layout(workshopDir, ids);
	mkdirSync(join(outDir, "maps", "workshop"), { recursive: true });
	for (const map of found) {
		place(map.src, join(outDir, map.rel));
	}
	for (const id of missing) {
		console.log(
			`missing    ${id}: steamcmd +force_install_dir <dir> +login anonymous +workshop_download_item 440 ${id} +quit`
		);
	}
	console.log(
		`${ids.length} Workshop maps in the cycle: ${found.length} laid out in ${join(outDir, "maps", "workshop")}, ${missing.length} missing`
	);
	console.log(
		`next: bun scripts/game/fastdl-sync.ts ${outDir} --only maps   (never with --delete)`
	);
	return 0;
}

if (import.meta.main) {
	process.exit(main(process.argv.slice(2)));
}
