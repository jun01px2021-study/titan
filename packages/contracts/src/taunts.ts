// Custom taunts as shop items (#1696): dances made by the community that TF2
// does not have. One row per taunt: the item's `function` (`slug`), which is
// also its command in the game chat (`!floss`), its classes, its author and
// the game files. Holding a copy is enough to dance it, and it can go in the
// eight taunt slots of a TF2 loadout (#2014).
//
// The game's copy of this table is titan-cosmetics/custom_taunts_rows.sp; the
// test scripts/game/custom-taunts.test.ts keeps the two the same. A new taunt
// is its slug in ./taunt-type and a new row at the END of both: the row number
// gives the shop item its legacy id. Only an upload whose licence lets us use,
// change and sell it may be added, with its author and licence here. Its dance
// for the site's preview is apps/web/public/art/taunts/<slug>.json
// (scripts/game/taunt_dances.py).
//
// Pure data: web, native and the server import this file.

import type { TfClass } from "./tf2-creations/common";

/** Item names of custom taunts start with this. */
export const TAUNT_NAME_PREFIX = "Taunt: ";

export type TauntQuality = "Rare" | "Epic" | "Legendary";

export interface CustomTaunt {
	/** Who made the animation, as they sign it. */
	author: string;
	/** The classes that can dance it. */
	classes: readonly [TfClass, ...TfClass[]];
	/** What the dance is, to follow "dance". */
	dance: string;
	/** The picture of the shop item, below the site's root. */
	image: string;
	licence: string;
	/** The class's body with the dance, on the servers and on FastDL; one file
	 * per class where it says "{class}". */
	model: string;
	/** The item's name after "Taunt: ". */
	name: string;
	quality: TauntQuality;
	/** The item's `function`, and its command after `!`. */
	slug: string;
	/** Where the author published it. */
	source: string;
	/** Not on sale yet: the servers do not have its files. Without this, the
	 * shop sells it as soon as the site is live. */
	waiting?: true;
}

/** "Scout", as TF2 writes the class. */
export const tauntClassName = (cls: TfClass): string =>
	`${cls.charAt(0).toUpperCase()}${cls.slice(1)}`;

/** The number of the first row's taunt in a saved TF2 loadout (#2014): far
 * above TF2's own item numbers, so a slot holds either in the same way. */
export const TITAN_TAUNT_DEFINDEX = 900_000;

/** The makers' own project, with the licence of its animations. */
const MESH2MOTION = "https://github.com/Mesh2Motion/mesh2motion-app";

export const TAUNTS: readonly CustomTaunt[] = [
	{
		author: "MEDIC is DEAD",
		classes: ["scout"],
		dance: "the Floss: hips one way, arms the other",
		image: "art/items/floss.webp",
		licence: "CC BY 4.0",
		model: "models/titan/taunts/floss_scout_v4.mdl",
		name: "Floss",
		quality: "Epic",
		slug: "floss",
		source: "https://gamebanana.com/mods/388986",
	},
	{
		author: "Mesh2Motion",
		classes: ["scout", "spy"],
		dance: "the Moonwalk: glide on the spot as if you walk backwards",
		image: "art/items/taunt-moonwalk.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/moonwalk_{class}_v1.mdl",
		name: "Moonwalk",
		quality: "Epic",
		slug: "moonwalk",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["sniper", "demoman"],
		dance: "the Air Guitar: a solo without a guitar",
		image: "art/items/taunt-guitar.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/guitar_{class}_v1.mdl",
		name: "Air Guitar",
		quality: "Epic",
		slug: "guitar",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["pyro"],
		dance: "the Air Drums: all the noise is in your head",
		image: "art/items/taunt-drums.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/drums_{class}_v1.mdl",
		name: "Air Drums",
		quality: "Rare",
		slug: "drums",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["soldier", "medic"],
		dance: "the Jumping Jacks: arms up, feet out, and back",
		image: "art/items/taunt-jacks.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/jacks_{class}_v1.mdl",
		name: "Jumping Jacks",
		quality: "Rare",
		slug: "jacks",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["heavy"],
		dance: "the Burpees: down to the floor and up again",
		image: "art/items/taunt-burpees.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/burpees_{class}_v1.mdl",
		name: "Burpees",
		quality: "Rare",
		slug: "burpees",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["demoman", "engineer"],
		dance: "the Charleston: swing your feet as in the 1920s",
		image: "art/items/taunt-charleston.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/charleston_{class}_v1.mdl",
		name: "Charleston",
		quality: "Epic",
		slug: "charleston",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["spy"],
		dance: "the Body Roll: one slow wave through the whole body",
		image: "art/items/taunt-bodyroll.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/bodyroll_{class}_v1.mdl",
		name: "Body Roll",
		quality: "Rare",
		slug: "bodyroll",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["heavy"],
		dance: "the Arm Pump: your arms go to the beat",
		image: "art/items/taunt-armpump.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/armpump_{class}_v1.mdl",
		name: "Arm Pump",
		quality: "Rare",
		slug: "armpump",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["pyro"],
		dance: "the Disco Reach: one hand to the sky, one on the hip",
		image: "art/items/taunt-disco.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/disco_{class}_v1.mdl",
		name: "Disco Reach",
		quality: "Rare",
		slug: "disco",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["engineer", "medic"],
		dance: "the Two-Step: a step to one side, then to the other",
		image: "art/items/taunt-twostep.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/twostep_{class}_v1.mdl",
		name: "Two-Step",
		quality: "Rare",
		slug: "twostep",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["sniper", "pyro"],
		dance: "the Dab: your face in one elbow, the other arm out",
		image: "art/items/taunt-dab.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/dab_{class}_v1.mdl",
		name: "Dab",
		quality: "Epic",
		slug: "dab",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["scout"],
		dance: "the Ninja Run: run on the spot with your arms behind you",
		image: "art/items/taunt-ninjarun.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/ninjarun_{class}_v1.mdl",
		name: "Ninja Run",
		quality: "Rare",
		slug: "ninjarun",
		source: MESH2MOTION,
	},
	{
		author: "Mesh2Motion",
		classes: ["soldier"],
		dance: "the Fist Pump: punch the air like the winner you are",
		image: "art/items/taunt-fistpump.webp",
		licence: "CC0 1.0",
		model: "models/titan/taunts/fistpump_{class}_v1.mdl",
		name: "Fist Pump",
		quality: "Rare",
		slug: "fistpump",
		source: MESH2MOTION,
	},
];

/** The taunt with this number in a TF2 loadout; undefined for TF2's own. */
export const titanTauntOf = (defindex: number): CustomTaunt | undefined =>
	TAUNTS[defindex - TITAN_TAUNT_DEFINDEX];

/** The number of a taunt in a TF2 loadout; undefined for a slug no row has. */
export function titanTauntDefindex(slug: string): number | undefined {
	const row = TAUNTS.findIndex((taunt) => taunt.slug === slug);
	return row === -1 ? undefined : TITAN_TAUNT_DEFINDEX + row;
}
