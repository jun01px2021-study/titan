/**
 * Farm defence in 3D: what each crop is made of at its three levels. TF2
 * models, like the rest of the field (defence-3d-spec.ts).
 *
 * A crop's pieces stand in its tile's space, in metres: x towards the robots,
 * y up, z towards the camera (defence-3d-view.ts).
 */
import type { DefenceCropId } from "@hype/contracts/farm-defence-rules";

import type { FarmPiece } from "../farm-3d-spec";
import { TILE, type Vec } from "./defence-3d-view";

const VINES = "props_foliage/island_plant_detailmodel04";
const LEAVES = "props_island/island_plant01_large";
const SPIKES = "props_foliage/spikeplant01";
const SMALL_PUMPKIN = "harvest/pumpkin/pumpkin_small";
const PUMPKIN = "props_halloween/pumpkin_explode";

/** The most a crop's leaves measure across: a little over a tile, or its
 * neighbours drown in them. A higher level is fuller, not wider. */
export const CROP_WIDTH = TILE.wide * 1.15;

const vines = (at: Vec, height: number, turn = 0, width = 1.15): FarmPiece => ({
	at,
	height,
	model: VINES,
	turn,
	width,
});

const leaves = (
	at: Vec,
	height: number,
	turn = 0,
	width = CROP_WIDTH
): FarmPiece => ({ at, height, model: LEAVES, turn, width });

const spikes = (at: Vec, height: number): FarmPiece => ({
	at,
	height,
	model: SPIKES,
	width: CROP_WIDTH,
});

/** A Soldier's rocket growing on its plant, nose up and leaning at the robots. */
const rocket = (at: Vec, height: number, lean = 24): FarmPiece => ({
	at,
	height,
	model: "weapons/w_models/w_rocket",
	paint: "#ff6b5a",
	tilt: [0, -lean],
});

const jar = (at: Vec, turn: number): FarmPiece => ({
	at,
	height: 0.3,
	model: "weapons/c_models/urinejar",
	tilt: [180, 0],
	turn,
});

const sapper = (at: Vec, turn: number, width = 0.34): FarmPiece => ({
	at,
	height: width,
	model: "buildables/sapper_placed",
	tilt: [62, 0],
	turn,
});

const smallPumpkin = (at: Vec, height: number, turn: number): FarmPiece => ({
	at,
	height,
	model: SMALL_PUMPKIN,
	// Its own skin is pale: next to the big ones it read as a peach.
	paint: "#b08e50",
	turn,
});

export interface CropLook {
	/** The bone that turns the gun to its target, for a crop that aims. */
	aims?: string;
	/** Where its shots start, tile space. */
	muzzle: Vec;
	pieces: readonly FarmPiece[];
}

type Levels = readonly [CropLook, CropLook, CropLook];

/** Each crop at its three levels. */
export const CROP_LOOKS: Readonly<Record<DefenceCropId, Levels>> = {
	cabbage: [
		{
			muzzle: [0.1, 0.7, 0],
			pieces: [leaves([0, 0, -0.08], 0.56, 0, 1.2), jar([0.22, 0, 0.34], 20)],
		},
		{
			muzzle: [0.1, 0.85, 0],
			pieces: [
				leaves([0, 0, -0.08], 0.74),
				jar([0.3, 0, 0.36], 20),
				jar([-0.16, 0, 0.42], -30),
			],
		},
		{
			muzzle: [0.1, 1, 0],
			pieces: [
				leaves([0, 0, -0.1], 0.95),
				leaves([0, 0, 0.02], 0.6, 50, 1.2),
				jar([0.36, 0, 0.34], 20),
				jar([-0.02, 0, 0.48], -30),
				jar([-0.38, 0, 0.32], 60),
			],
		},
	],
	peppers: [
		{
			muzzle: [0.3, 0.75, 0],
			pieces: [
				spikes([0, 0, 0], 0.62),
				rocket([0.12, 0.12, 0.14], 0.5),
				rocket([-0.16, 0.1, -0.06], 0.42),
			],
		},
		{
			muzzle: [0.3, 0.85, 0],
			pieces: [
				spikes([0, 0, 0], 0.76),
				rocket([0.2, 0.12, 0.18], 0.55),
				rocket([-0.06, 0.12, 0.24], 0.5),
				rocket([0.08, 0.12, -0.16], 0.55),
				rocket([-0.24, 0.1, -0.02], 0.48),
			],
		},
		{
			muzzle: [0.35, 1, 0],
			pieces: [
				spikes([0, 0, -0.04], 0.8),
				{
					at: [0.04, 0.5, 0],
					height: 0.4,
					model: "buildables/sentry3_rockets",
					turn: 90,
				},
				rocket([0.3, 0.1, 0.3], 0.5),
				rocket([-0.3, 0.1, 0.26], 0.5),
			],
		},
	],
	pumpkin: [
		{
			muzzle: [0, 0.5, 0],
			pieces: [
				vines([-0.1, 0, -0.16], 0.42),
				{ at: [0, 0, 0.04], height: 0.66, model: PUMPKIN, turn: 90 },
			],
		},
		{
			muzzle: [0, 0.6, 0],
			pieces: [
				vines([-0.12, 0, -0.18], 0.5),
				{ at: [0, 0, 0], height: 0.84, model: PUMPKIN, turn: 90 },
				smallPumpkin([-0.42, 0, 0.3], 0.26, 60),
				smallPumpkin([0.4, 0, 0.38], 0.22, 120),
			],
		},
		{
			muzzle: [0, 0.7, 0],
			pieces: [
				vines([-0.14, 0, -0.18], 0.56),
				{ at: [0.06, 0.12, -0.06], height: 0.92, model: PUMPKIN, turn: 90 },
				{
					at: [0, 0, 0.42],
					height: 0.4,
					model: "props_trainyard/cart_bomb_separate",
				},
				smallPumpkin([-0.46, 0, 0.22], 0.28, 60),
			],
		},
	],
	squash: [
		{
			aims: "upper_telescope_01",
			muzzle: [0.42, 0.68, 0],
			pieces: [
				vines([-0.12, 0, -0.14], 0.36),
				{
					at: [0, 0, 0],
					height: 0.86,
					model: "buildables/sentry1",
					tilt: [180, 0],
					turn: 90,
				},
				smallPumpkin([-0.34, 0, 0.34], 0.22, 10),
			],
		},
		{
			aims: "upper_telescope_01",
			muzzle: [0.46, 0.78, 0],
			pieces: [
				vines([-0.12, 0, -0.14], 0.4),
				{
					at: [0, 0, 0],
					height: 0.98,
					model: "buildables/sentry2",
					turn: 90,
				},
				smallPumpkin([-0.36, 0, 0.36], 0.25, 10),
			],
		},
		{
			aims: "upper_telescope_01",
			muzzle: [0.48, 0.84, 0],
			pieces: [
				vines([-0.12, 0, -0.14], 0.44),
				{
					at: [0, 0, 0],
					height: 1.14,
					model: "buildables/sentry3",
					turn: 90,
				},
				smallPumpkin([-0.36, 0, 0.38], 0.28, 10),
				smallPumpkin([0.34, 0, 0.46], 0.2, 80),
			],
		},
	],
	vine: [
		{
			muzzle: [0, 0.35, 0],
			pieces: [vines([0, 0, -0.06], 0.42, 0, 1.2), sapper([0.02, 0, 0.2], 0)],
		},
		{
			muzzle: [0, 0.4, 0],
			pieces: [
				vines([0.12, 0, -0.14], 0.54),
				vines([-0.14, 0, 0.04], 0.44, 80),
				sapper([0.24, 0, 0.24], 14),
				sapper([-0.22, 0, 0.3], -16),
			],
		},
		{
			muzzle: [0, 0.5, 0],
			pieces: [
				vines([0.14, 0, -0.16], 0.72),
				vines([-0.14, 0, -0.06], 0.6, 80),
				vines([0, 0, 0.1], 0.42, 150, 1.2),
				sapper([0.34, 0, 0.26], 14),
				sapper([-0.34, 0, 0.3], -16),
				sapper([0, 0.02, 0.44], 0, 0.38),
			],
		},
	],
};
