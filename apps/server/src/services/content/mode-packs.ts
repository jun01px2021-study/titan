// The game-mode content packs: which maps each one holds, and which map
// configs, plugins and configs name the models, materials, sounds and
// particles it must carry. `build-content-manifest.ts --pack <key>=mode:<dir>`
// resolves them (mode-assets.ts), so a file a config starts to use lands in
// the pack without a change here. The Freak Fortress pack is ff2-pack.ts.

import { FF2_PACK } from "./ff2-pack";

export interface ModePack {
	/**
	 * Configs under `addons/sourcemod/` that name assets. A path that ends in
	 * `/` takes every file in that folder and below it.
	 */
	configs: readonly string[];
	description: string;
	/** Packs whose files this one leaves out. */
	excludePacks: readonly string[];
	key: string;
	/**
	 * Map configs under `game/custom/hub/map-cfg/`. The plugins they load are
	 * read for assets.
	 */
	mapConfigs: readonly string[];
	/** Maps in the pack: `maps/<prefix>*.bsp`. */
	mapPrefixes: readonly string[];
	name: string;
	/** Plugins under `addons/sourcemod/` that no map config loads. */
	plugins: readonly string[];
	/**
	 * The mode's plugin sources in this repo, under `game/server/plugins/`
	 * (`.sp` and `.inc`; a path that ends in `/` takes the folder and below).
	 * They name the mode's own models, materials and sounds, which the pack
	 * then carries even when the build machine has no compiled plugin.
	 */
	sources?: readonly string[];
}

const SHARED_PACKS = ["core", "mode-mvm"] as const;

export const MODE_PACKS: readonly ModePack[] = [
	{
		// The bosses' own files are the Freak Fortress pack (ff2-pack.ts).
		configs: [],
		description:
			"Versus Saxton Hale maps and stomp sounds. The bosses are in the Freak Fortress pack.",
		excludePacks: [...SHARED_PACKS, FF2_PACK.key],
		key: "mode-vsh",
		mapConfigs: ["freakfortress/vsh_.cfg"],
		mapPrefixes: ["vsh_"],
		name: "Versus Saxton Hale",
		plugins: [],
	},
	{
		configs: [],
		description:
			"Deathrun maps from Titan's map library, with the mode's models, materials and sounds.",
		excludePacks: SHARED_PACKS,
		key: "mode-deathrun",
		mapConfigs: ["deathrun/dr_.cfg"],
		mapPrefixes: ["dr_"],
		name: "Deathrun",
		plugins: [],
	},
	{
		configs: [],
		description: "Surf maps from Titan's map library.",
		excludePacks: SHARED_PACKS,
		key: "mode-surf",
		mapConfigs: ["surf/surf_.cfg"],
		mapPrefixes: ["surf_"],
		name: "Surf",
		plugins: [],
	},
	{
		configs: [],
		description: "Rocket jump, sticky jump and bunny hop maps.",
		excludePacks: SHARED_PACKS,
		key: "mode-jump",
		mapConfigs: ["jump/jump_.cfg", "surf/bhop_.cfg"],
		mapPrefixes: ["jump_", "bhop_"],
		name: "Jump and Bunny Hop",
		plugins: [],
	},
	{
		configs: ["data/prophunt/"],
		description:
			"Prop Hunt maps from Titan's map library, with the mode's sounds.",
		excludePacks: SHARED_PACKS,
		key: "mode-prophunt",
		mapConfigs: ["prophunt/ph_.cfg"],
		mapPrefixes: ["ph_"],
		name: "Prop Hunt",
		plugins: [],
	},
	{
		configs: ["configs/szf/"],
		description:
			"Super Zombie Fortress maps from Titan's map library, with the infected models and the music.",
		excludePacks: SHARED_PACKS,
		key: "mode-szf",
		mapConfigs: ["superzombiefortress/szf_.cfg"],
		mapPrefixes: ["szf_"],
		name: "Super Zombie Fortress",
		plugins: [],
	},
	{
		// Every boss profile of every pack, so a boss pack vote never leaves
		// a player without the boss (titantf/titan#43). The plugin source names
		// the mode's own pages, traps, music and ambience (#554). Credits:
		// docs/game/SLENDER.md.
		configs: ["configs/sf2/"],
		description:
			"Slender Fortress maps, the mode's pages, traps, music and sounds, and the models, materials and sounds of every boss in every boss pack.",
		excludePacks: SHARED_PACKS,
		key: "mode-sf2",
		mapConfigs: ["slender/slender_.cfg"],
		mapPrefixes: ["slender_"],
		name: "Slender Fortress",
		plugins: [],
		sources: ["slender/"],
	},
	{
		// No map config yet: the mode is not in the rotation (#110).
		configs: [],
		description:
			"Zombie Mod, Zombie Escape and Zombie Infection maps from Titan's map library.",
		excludePacks: SHARED_PACKS,
		key: "mode-zombie",
		mapConfigs: [],
		mapPrefixes: ["ze_", "zm_", "zom_"],
		name: "Zombie Mod and Zombie Escape",
		plugins: ["plugins/zombieescape.smx"],
	},
	{
		configs: ["configs/dodgeball/", "configs/quake/"],
		description: "Dodgeball maps from Titan's map library.",
		excludePacks: SHARED_PACKS,
		key: "mode-dodgeball",
		mapConfigs: ["dodgeball/tfdb_.cfg"],
		mapPrefixes: ["tfdb_"],
		name: "Dodgeball",
		plugins: [],
	},
];

/** The packs of a `--pack <key>=mode:` spec; `all` is every mode, in order. */
export function selectModePacks(key: string): readonly ModePack[] {
	const modes =
		key === "all" ? MODE_PACKS : MODE_PACKS.filter((mode) => mode.key === key);
	if (modes.length === 0) {
		throw new Error(
			`Unknown mode pack "${key}" (expected all, ${MODE_PACKS.map((mode) => mode.key).join(", ")})`
		);
	}
	return modes;
}
