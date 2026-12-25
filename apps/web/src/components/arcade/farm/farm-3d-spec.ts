/**
 * Titan Farm in 3D: what stands where. Every piece is a real TF2 model,
 * converted from the game files by tools/tf-assets and served with the other
 * converted models under /assets/tf/models (no three.js here, so tests and
 * the server can read it). Sources: apps/web/ART-CREDITS.md.
 *
 * Bed space, in metres: x to the right of the bed as you look at it, y up
 * from the soil, z towards you. The crop grows from the middle of the soil.
 */

import { FARM_SITES } from "./farm-3d-buildings-spec";
import type { FarmStage } from "./farm-art-crops";

/** A model, by its TF2 path under models/ without .mdl. */
export interface FarmPiece {
	/** Where its foot stands, bed space (metres). */
	at: readonly [number, number, number];
	/** Its height in metres: the model is scaled to it. */
	height: number;
	model: string;
	/** Paints it this colour (multiplied over its own texture). */
	paint?: string;
	/** For a model of a whole field: keeps only the plants inside this
	 * patch, its middle (x, z) and its width and depth, in the model's own
	 * metres. */
	patch?: {
		at: readonly [number, number];
		size: readonly [number, number];
	};
	/** Leans it: degrees about x (towards you) and z (to the side). */
	tilt?: readonly [number, number];
	/** Degrees about the upright. */
	turn?: number;
	/** The most it may measure across, each way, metres: a wider one is pressed
	 * together and keeps its height. */
	width?: number;
}

/** The crate bed the crop grows in and the yard round it, at TF2's own size. */
export const FARM_BED = {
	/** The bed: the Swamp "Cracky Pop!" crate tray, the same as the flat art. */
	model: "props_swamp/crate_ref",
	/** Its width across, metres. */
	width: 1.5,
} as const;

/** The row the beds stand in, side by side with the picked one in the middle. */
export const FARM_ROW = {
	/** Metres from the middle of one bed to the middle of the next. */
	apart: 1.8,
	/** How many beds show on each side of the middle one. */
	reach: 2,
} as const;

/** Where the beds that show can stand, metres to the side of the middle. */
export const rowSlots = (): number[] =>
	Array.from(
		{ length: FARM_ROW.reach * 2 + 1 },
		(_, i) => (i - FARM_ROW.reach) * FARM_ROW.apart
	);

/** The yard props behind the row, at their real TF2 size (`height` is theirs). */
export const FARM_YARD: readonly FarmPiece[] = [
	{
		at: [-2.7, 0, -2.5],
		height: 0.95,
		model: "props_gameplay/haybale",
		turn: 20,
	},
	{ at: [-1.75, 0, -2.05], height: 1.05, model: "props_farm/wooden_barrel" },
	{
		at: [-2.15, 0, -1.75],
		height: 1.55,
		model: "props_farm/tools_fork",
		tilt: [-6, -16],
		turn: 70,
	},
	{
		at: [-0.95, 0, -1.3],
		height: 0.42,
		model: "props_2fort/metalbucket001",
		turn: 30,
	},
	{
		at: [2.5, 0, -2.3],
		height: 0.85,
		model: "props_forest/wheelbarrow",
		turn: -35,
	},
	{
		at: [1.65, 0, -2.55],
		height: 1.4,
		model: "props_farm/tools_shovel",
		tilt: [-8, 14],
		turn: -20,
	},
	{
		at: [1.1, 0, -1.4],
		height: 0.55,
		model: "props_granary/grain_sack",
		turn: -60,
	},
	{
		at: [3.1, 0, -1.5],
		height: 0.45,
		model: "props_forest/milk_crate",
		turn: 15,
	},
];

/** The soil in the tray by tier (contracts/farm-land): the colour laid over
 * its picture. */
export const FARM_SOIL_TINTS = [
	0xff_ff_ff, 0xd8_c8_70, 0xa0_78_5c, 0xff_c8_4a,
] as const;

/** One sack a soil tier leans against the front of the bed: where it stands,
 * z counted from the crate's front. */
export const FARM_SOIL_SACKS: readonly FarmPiece[] = [
	{
		at: [-0.58, 0, 0.17],
		height: 0.24,
		model: "props_granary/grain_sack",
		turn: 12,
	},
	{
		at: [-0.24, 0, 0.2],
		height: 0.24,
		model: "props_granary/grain_sack",
		turn: -18,
	},
	{
		at: [-0.42, 0.2, 0.17],
		height: 0.22,
		model: "props_granary/grain_sack",
		turn: 40,
	},
];

/** How much bigger than TF2's own size the crop grows, so it reads as the
 * game's centre the way the flat art did. */
export const FARM_CROP_SCALE = 1.35;

/** The 2Fort metal bucket that swings in and tips when you water. */
export const FARM_BUCKET = "props_2fort/metalbucket001";

/** The pieces of one crop stage. */
type Stages = readonly [
	readonly FarmPiece[],
	readonly FarmPiece[],
	readonly FarmPiece[],
	readonly FarmPiece[],
];

const SPROUT = "props_foliage/island_plant_detailmodel03";
const VINES = "props_foliage/island_plant_detailmodel04";
const TUFT = "props_swamp/tallgrass_01";
/** TF2's corn is a whole field, two long rows of stalks: the bed grows a
 * patch out of the middle of one row. */
const CORN = "props_foliage/corn_plant01";
const CORN_PATCH = { at: [-8, -16], size: [4, 2] } as const;

/** A Soldier's rocket standing nose up, painted TF2 team red. */
const rocket = (at: FarmPiece["at"], height: number): FarmPiece => ({
	at,
	height,
	model: "weapons/w_models/w_rocket",
	paint: "#ff6b5a",
});

/** A crit bolt from the crit power-up, floating round the ripe corn. */
const crit = (
	at: FarmPiece["at"],
	height: number,
	turn: number
): FarmPiece => ({
	at,
	height,
	model: "pickups/pickup_powerup_crit",
	turn,
});

const sprout = (model = SPROUT): FarmPiece[] => [
	{ at: [0, 0, 0], height: 0.28, model },
];

/**
 * Each crop at its four stages, the same TF2 models the flat art was drawn
 * from: Seedling, Tree, Fruit, Harvest.
 */
export const FARM_CROPS: Record<string, Stages> = {
	cabbage: [
		sprout(),
		[
			{
				at: [0, 0, 0],
				height: 0.42,
				model: "props_island/island_plant01_large",
			},
		],
		[
			{
				at: [0, 0, 0],
				height: 0.7,
				model: "props_island/island_plant01_large",
			},
		],
		[
			{
				at: [0, 0, 0],
				height: 0.78,
				model: "props_island/island_plant01_large",
			},
			{
				at: [0.3, 0, 0.3],
				height: 0.2,
				model: "items/medkit_medium",
				turn: 160,
			},
		],
	],
	corn: [
		sprout(TUFT),
		[{ at: [0, 0, 0], height: 0.7, model: CORN, patch: CORN_PATCH }],
		[{ at: [0, 0, 0], height: 1.15, model: CORN, patch: CORN_PATCH }],
		[
			{ at: [0, 0, 0], height: 1.3, model: CORN, patch: CORN_PATCH },
			{
				at: [0.42, 0, 0.32],
				height: 0.1,
				model: "weapons/c_models/c_bread/c_bread_cornbread",
				turn: 30,
			},
			crit([-0.56, 0.72, 0.14], 0.3, 20),
			crit([0.54, 0.92, 0.04], 0.32, -20),
			crit([0.62, 0.46, 0.2], 0.24, -35),
		],
	],
	peppers: [
		sprout("props_foliage/island_plant_detailmodel01"),
		[{ at: [0, 0, 0], height: 0.45, model: "props_foliage/spikeplant01" }],
		[{ at: [0, 0, 0], height: 0.72, model: "props_foliage/spikeplant01" }],
		[
			{ at: [0, 0, 0], height: 0.76, model: "props_foliage/spikeplant01" },
			rocket([0, 0, 0.04], 0.5),
			rocket([-0.2, 0, 0.12], 0.38),
			rocket([0.21, 0, 0.14], 0.34),
		],
	],
	pumpkin: [
		sprout(),
		[{ at: [0, 0, 0], height: 0.42, model: VINES }],
		[
			{ at: [0, 0, -0.08], height: 0.4, model: VINES },
			{
				at: [0.08, 0, 0.12],
				height: 0.42,
				model: "props_halloween/pumpkin_01",
				turn: 20,
			},
		],
		[
			{ at: [-0.1, 0, -0.12], height: 0.4, model: VINES },
			{
				at: [0.06, 0, 0.1],
				height: 0.66,
				model: "props_halloween/pumpkin_explode",
				turn: 25,
			},
		],
	],
	squash: [
		sprout(),
		[{ at: [0, 0, 0], height: 0.42, model: VINES }],
		[
			{ at: [0, 0, -0.08], height: 0.42, model: VINES },
			{
				at: [0.16, 0, 0.14],
				height: 0.22,
				model: "harvest/pumpkin/pumpkin_small",
				turn: -30,
			},
		],
		[
			{ at: [-0.1, 0, -0.12], height: 0.42, model: VINES },
			{
				at: [0.02, 0, 0.05],
				height: 0.62,
				model: "buildables/sentry1",
				tilt: [180, 0],
				turn: 135,
			},
			{
				at: [-0.36, 0, 0.24],
				height: 0.22,
				model: "harvest/pumpkin/pumpkin_small",
				turn: 10,
			},
		],
	],
	wheat: [
		sprout(TUFT),
		[{ at: [0, 0, 0], height: 0.5, model: "props_foliage/grass_02" }],
		[
			{ at: [-0.12, 0, -0.06], height: 0.78, model: "props_foliage/grass_02" },
			{
				at: [0.16, 0, 0.08],
				height: 0.62,
				model: "props_foliage/grass_01",
				turn: 60,
			},
		],
		[
			{ at: [-0.12, 0, -0.06], height: 0.86, model: "props_foliage/grass_02" },
			{
				at: [0.16, 0, 0.08],
				height: 0.7,
				model: "props_foliage/grass_01",
				turn: 60,
			},
			{
				at: [0.02, 0.01, 0.34],
				height: 0.14,
				model: "weapons/c_models/c_sandwich/c_sandwich",
				turn: -20,
			},
		],
	],
};

/** The pieces of crop `id` at `stage`; an id the farm does not know grows as squash. */
export function cropPieces(id: string, stage: FarmStage): readonly FarmPiece[] {
	const stages = FARM_CROPS[id] ?? FARM_CROPS.squash;
	return stages?.[stage] ?? [];
}

/** Every model the farm can show, for preloading and the asset check. */
export function farmModels(): string[] {
	const all = new Set<string>([FARM_BED.model, FARM_BUCKET]);
	const buildings = Object.values(FARM_SITES).flatMap((site) => site.pieces);
	for (const piece of [...FARM_YARD, ...FARM_SOIL_SACKS, ...buildings]) {
		all.add(piece.model);
	}
	for (const stages of Object.values(FARM_CROPS)) {
		for (const stage of stages) {
			for (const piece of stage) {
				all.add(piece.model);
			}
		}
	}
	return [...all].sort();
}

/** The TF2 map the farm stands in, by theme: Harvest by day, the Harvest
 * Event by night, at the RED farmhouse yard. */
export const FARM_MAPS = {
	day: { id: "koth_harvest_final", spot: "red-yard" },
	night: { id: "koth_harvest_event", spot: "red-yard" },
} as const;

/** Where the bed stands from that spot, metres along its facing: out in
 * the open yard, clear of the porch, the farmhouse behind it. */
export const FARM_BED_AT = [0, 11] as const;
