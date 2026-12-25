/**
 * No live Titan Launcher pack may replace one of TF2's own files, apart from
 * the few that are meant to (`MEANT_REPLACEMENTS`): a pack in `tf/custom` wins
 * over the game on every server (titantf/titan#2083). The pack build checks
 * this too; this finds what was published in another way. Run by
 * .github/workflows/launcher-packs.yml with the listings of the stock game:
 *
 *   bun scripts/game/launcher-pack-stock.ts <tf folder> <hl2 folder>
 */
import {
	readStockPaths,
	stockClashes,
} from "../../apps/server/src/services/content/stock-files";
import { packFiles, packKeys } from "./launcher-pack-files";

const SHOWN = 20;

async function main(): Promise<void> {
	const dirs = process.argv.slice(2);
	if (dirs.length === 0) {
		throw new Error("name the folders with the stock *_dir.vpk files");
	}
	const stock = await readStockPaths(dirs);
	const keys = await packKeys();
	console.log(`${stock.size} files in the stock game, ${keys.length} packs`);
	for (const key of keys) {
		const files = await packFiles(key);
		const clashes = stockClashes(files, stock);
		console.log(
			`${key}: ${files.length} files, ${clashes.length} replace TF2's own`
		);
		for (const path of clashes.slice(0, SHOWN)) {
			console.log(`  ${path}`);
		}
		if (clashes.length > 0) {
			process.exitCode = 1;
			console.log(
				`::error::${key}: ${clashes.length} files replace TF2's own for every player with the pack. Publish it without them (#2083)`
			);
		}
	}
}

await main();
