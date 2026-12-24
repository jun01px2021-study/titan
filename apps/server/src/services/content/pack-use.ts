// Which content packs a game server uses on a map (#1442). A player is only
// told about an outdated pack that the server they join needs.
//
//   maps-*   the pack holds the map itself (`maps/<map>.bsp`)
//   mode-*   the map belongs to the pack's game mode, by its prefix
//   others   on every map (core, and any pack added later without a rule)
import { ContentPackModel } from "@hype/db";

import { FF2_PACK } from "./ff2-pack";
import { MODE_PACKS } from "./mode-packs";

const MAP_PACK = "maps-";

/** Mode packs that hold no maps of their own, so their entry names no prefix. */
const ASSET_PACK_MAPS: Readonly<Record<string, readonly string[]>> = {
	[FF2_PACK.key]: ["vsh_", "ff2_"],
	"mode-mvm": ["mvm_"],
	"mode-sf2": ["slender_"],
};

/** The map prefixes a mode pack is for, or null when no rule names the pack. */
function prefixesOf(key: string): readonly string[] | null {
	const own = MODE_PACKS.find((pack) => pack.key === key)?.mapPrefixes ?? [];
	return own.length > 0 ? own : (ASSET_PACK_MAPS[key] ?? null);
}

/** Whether `map` belongs to the pack's game mode; true for a pack without a rule. */
export function modeUsesPack(key: string, map: string): boolean {
	const prefixes = prefixesOf(key);
	return prefixes === null || prefixes.some((prefix) => map.startsWith(prefix));
}

/** The keys out of `keys` that a server uses on `map` (a map name without its folder). */
export async function packsUsedOn(
	map: string,
	keys: readonly string[]
): Promise<Set<string>> {
	const name = map.toLowerCase();
	const used = new Set(
		keys.filter((key) => !key.startsWith(MAP_PACK) && modeUsesPack(key, name))
	);
	const mapPacks = keys.filter((key) => key.startsWith(MAP_PACK));
	if (mapPacks.length > 0) {
		const holding = await ContentPackModel.find(
			{ "files.path": `maps/${name}.bsp`, key: { $in: mapPacks } },
			{ key: 1 }
		).lean();
		for (const pack of holding) {
			used.add(pack.key);
		}
	}
	return used;
}
