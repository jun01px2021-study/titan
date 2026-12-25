// The stock game's own files, and the check that no launcher pack replaces one
// by accident. TF2 reads `tf/custom` before its own archives, so a pack file on
// one of TF2's paths wins for every player with the pack, on every server:
// `core` once gave TF2's own BLU Spy the face of a skin (titantf/titan#2083).
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { parseVpkDirectory } from "./source-formats";

const VPK_DIRECTORY_RE = /_dir\.vpk$/iu;
const MAP_RE = /^maps\//iu;
const SHOWN = 20;

/**
 * TF2 files that packs replace on purpose: the start of the path, lower case.
 * Everything else belongs in a folder of its own.
 */
export const MEANT_REPLACEMENTS: readonly string[] = [
	// Wave bar and bomb icons of the Mann vs Machine missions.
	"materials/hud/bomb_",
	"materials/hud/hud_mvm_bomb_upgrade_",
	"materials/hud/leaderboard_class_",
	"materials/hud/mvm_cash.",
	"materials/hud/tank_track_blue.",
	"materials/hud/tournament_panel_blu.",
	// The tank with one more skin, `fast_tank`; its first two are TF2's.
	"models/bots/boss_bot/boss_tank.",
	"models/bots/boss_bot/boss_tank_damage",
	// Sniper robots whose eyes take the colour that a mission gives them.
	"materials/models/bots/sniper/sniper_bot_",
];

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

/** The files that would replace one of TF2's own, without the meant ones. */
export function stockClashes(
	files: readonly { path: string }[],
	stock: ReadonlySet<string>
): string[] {
	return files
		.map((file) => file.path)
		.filter((path) => {
			const lower = path.toLowerCase();
			return (
				stock.has(lower) &&
				!MEANT_REPLACEMENTS.some((start) => lower.startsWith(start))
			);
		})
		.sort();
}

/**
 * Throws when a pack would replace TF2's own files, or when that cannot be
 * checked because there is no stock listing. Maps need none.
 */
export function assertNoStockClash(
	key: string,
	files: readonly { path: string }[],
	stock: ReadonlySet<string>
): void {
	if (stock.size === 0) {
		if (files.some((file) => !MAP_RE.test(file.path))) {
			throw new Error(
				`${key}: pass --stock <dir> (a server's tf/ and hl2/), so that no file replaces one of TF2's own`
			);
		}
		return;
	}
	const clashes = stockClashes(files, stock);
	if (clashes.length > 0) {
		const more = clashes.length - SHOWN;
		throw new Error(
			[
				`${key}: ${clashes.length} files would replace TF2's own for every player with the pack. Give them a folder of their own, leave them out with --exclude, or, when it is meant, add them to MEANT_REPLACEMENTS (stock-files.ts):`,
				...clashes.slice(0, SHOWN).map((path) => `  ${path}`),
				...(more > 0 ? [`  and ${more} more`] : []),
			].join("\n")
		);
	}
}
