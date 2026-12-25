/**
 * Titan Farm in 3D: the farm's buildings (@hype/contracts/farm-buildings) and
 * where they stand in the yard. Every piece is a real TF2 model like the rest
 * of the farm (farm-3d-spec.ts); the greenhouse's panes are the only thing
 * drawn here. No three.js, so tests can read it.
 */
import type { FarmBuildingId } from "@hype/contracts/farm-buildings";
import type { FarmPiece } from "./farm-3d-spec";

/** A flat pane of glass: its middle and its size, metres. */
export interface FarmPane {
	at: readonly [number, number, number];
	size: readonly [number, number];
	/** Degrees about x, before the turn. */
	tilt?: number;
	/** Degrees about the upright. */
	turn?: number;
}

export interface FarmSite {
	/** Its middle in bed space, x and z (metres): it stands on the ground there. */
	at: readonly [number, number];
	panes?: readonly FarmPane[];
	/** Its pieces, counted from its middle. */
	pieces: readonly FarmPiece[];
	/** Where water sprays up, counted from its middle. */
	sprays?: readonly (readonly [number, number, number])[];
	/** Degrees about the upright. */
	turn?: number;
}

/** 2Fort's window frame, painted white: the walls and the roof of the greenhouse. */
const FRAME = "props_2fort/window004";
const FRAME_PAINT = "#f4fff2";
/** Metres from one frame to the next along the greenhouse. */
const BAY = 1.02;
const LEAVES = "props_island/island_plant01_large";

const wall = (x: number, z: number, turn: number): FarmPiece => ({
	at: [x, 0, z],
	height: 1.4,
	model: FRAME,
	paint: FRAME_PAINT,
	turn,
});

/** One frame of a roof slope: the front one leans back, the back one forward. */
const roof = (x: number, front: boolean): FarmPiece => ({
	at: [x, 1.36, front ? 0.42 : -0.42],
	height: 1.13,
	model: FRAME,
	paint: FRAME_PAINT,
	tilt: [0, -37.4],
	turn: front ? 90 : -90,
});

const plant = (x: number, height: number, turn: number): FarmPiece => ({
	at: [x, 0, 0],
	height,
	model: LEAVES,
	turn,
});

/** Where the four spigots stand along the back of the beds, metres. */
const SPIGOTS = [-2.7, -0.9, 0.9, 2.7] as const;

export const FARM_SITES: Readonly<Record<FarmBuildingId, FarmSite>> = {
	greenhouse: {
		at: [-2.1, -4.45],
		panes: [
			{ at: [0, 0.7, 0.85], size: [3.06, 1.36] },
			{ at: [0, 1.92, 0.42], size: [3.06, 1.36], tilt: -37.4 },
			{ at: [-1.53, 0.7, 0], size: [1.7, 1.36], turn: 90 },
			{ at: [1.53, 0.7, 0], size: [1.7, 1.36], turn: 90 },
		],
		pieces: [
			...[-BAY, 0, BAY].flatMap((x) => [
				wall(x, 0.85, 90),
				wall(x, -0.85, 90),
				roof(x, true),
				roof(x, false),
			]),
			wall(-1.53, 0.45, 0),
			wall(-1.53, -0.45, 0),
			wall(1.53, 0.45, 0),
			wall(1.53, -0.45, 0),
			plant(-1, 0.85, 0),
			plant(0, 1, 60),
			plant(1, 0.8, 140),
		],
		turn: 24,
	},
	shed: {
		at: [1.3, -3.6],
		pieces: [
			{
				at: [0, 0, -0.6],
				height: 2.3,
				model: "props_farm/wood_shack001",
				turn: 90,
				width: 1.7,
			},
			{
				at: [0, 1.5, 0.3],
				height: 0.42,
				model: "props_farm/awning002",
				turn: -90,
				width: 1.9,
			},
			{ at: [0, 0, 0.35], height: 1.25, model: "buildables/dispenser_light" },
		],
		turn: -10,
	},
	silo: {
		// Between the greenhouse and the shed, low enough that its dome is in the
		// picture on a phone and a wide screen.
		at: [0.3, -6.4],
		pieces: [
			{
				at: [0, 0, 0],
				height: 3.2,
				model: "props_skybox/farm_silo",
				turn: 20,
			},
		],
	},
	sprinklers: {
		at: [0, -0.95],
		pieces: SPIGOTS.map((x) => ({
			at: [x, 0, 0],
			height: 0.6,
			model: "props_farm/water_spigot",
			turn: x < 0 ? 20 : -20,
		})),
		sprays: SPIGOTS.map((x) => [x, 0.56, 0]),
	},
};

/** The drops one spray holds in the air, and the seconds each one flies. */
export const SPRAY_DROPS = 16;
const FLIGHT = 0.9;
/** Degrees between one drop's way out and the next one's, so they never line up. */
const FAN = 137.5 * (Math.PI / 180);

/** Where drop `i` of a spray is `t` seconds in, metres from its nozzle: up in
 * an arc, out to its own side, and down again. */
export function sprayDrop(i: number, t: number): [number, number, number] {
	const age = ((t / FLIGHT + i / SPRAY_DROPS) % 1) * FLIGHT;
	const way = i * FAN;
	return [
		Math.cos(way) * 0.5 * age,
		(2.1 - 2.5 * age) * age,
		Math.sin(way) * 0.3 * age,
	];
}
