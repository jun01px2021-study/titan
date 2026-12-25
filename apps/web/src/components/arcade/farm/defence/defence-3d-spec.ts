/**
 * Farm defence in 3D: what each thing on the field is made of. Every piece is
 * a TF2 model converted from the game files (tools/tf-assets) and served with
 * the others under /assets/tf (no three.js here). Sources: ART-CREDITS.md.
 *
 * A crop's pieces stand in its tile's space, in metres: x towards the robots,
 * y up, z towards the camera (defence-3d-view.ts).
 */
import type {
	DefenceCropId,
	DefenceRobotId,
} from "@hype/contracts/farm-defence-rules";
import type { RobotSpec } from "@hype/tf-stage";

import type { FarmPiece } from "../farm-3d-spec";
import type { Vec } from "./defence-3d-view";

/** Where the field lies on Harvest: beside the RED yard, on level ground. The
 * middle of the barn's side of the first lane, in the map's own metres, and
 * the turn about the upright from field space to the map's. */
export const DEFENCE_PLACE = {
	at: [5.9, 0, 28] as Vec,
	turn: Math.PI / 2,
} as const;

/** The map's own rocks, grass and barrels in this box (field space) make way. */
export const DEFENCE_CLEAR = {
	least: [-4.8, -0.6, -0.3] as Vec,
	most: [12.6, 1.4, 8.4] as Vec,
} as const;

/* ---------------------------------- crops --------------------------------- */

const VINES = "props_foliage/island_plant_detailmodel04";
const LEAVES = "props_island/island_plant01_large";
const SPIKES = "props_foliage/spikeplant01";
const SMALL_PUMPKIN = "harvest/pumpkin/pumpkin_small";
const PUMPKIN = "props_halloween/pumpkin_explode";

const vines = (at: Vec, height: number, turn = 0): FarmPiece => ({
	at,
	height,
	model: VINES,
	turn,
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
			pieces: [
				{ at: [0, 0, -0.08], height: 0.62, model: LEAVES },
				jar([0.22, 0, 0.34], 20),
			],
		},
		{
			muzzle: [0.1, 0.85, 0],
			pieces: [
				{ at: [0, 0, -0.08], height: 0.78, model: LEAVES },
				jar([0.3, 0, 0.36], 20),
				jar([-0.16, 0, 0.42], -30),
			],
		},
		{
			muzzle: [0.1, 1, 0],
			pieces: [
				{ at: [0, 0, -0.1], height: 0.95, model: LEAVES },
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
				{ at: [0, 0, 0], height: 0.62, model: SPIKES },
				rocket([0.12, 0.12, 0.14], 0.5),
				rocket([-0.16, 0.1, -0.06], 0.42),
			],
		},
		{
			muzzle: [0.3, 0.85, 0],
			pieces: [
				{ at: [0, 0, 0], height: 0.76, model: SPIKES },
				rocket([0.2, 0.12, 0.18], 0.55),
				rocket([-0.06, 0.12, 0.24], 0.5),
				rocket([0.08, 0.12, -0.16], 0.55),
				rocket([-0.24, 0.1, -0.02], 0.48),
			],
		},
		{
			muzzle: [0.35, 1, 0],
			pieces: [
				{ at: [0, 0, -0.04], height: 0.8, model: SPIKES },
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
				vines([-0.14, 0, -0.22], 0.56),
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
			pieces: [vines([0, 0, -0.06], 0.5), sapper([0.02, 0, 0.2], 0)],
		},
		{
			muzzle: [0, 0.4, 0],
			pieces: [
				vines([0.1, 0, -0.14], 0.58),
				vines([-0.22, 0, 0.02], 0.46, 80),
				sapper([0.24, 0, 0.24], 14),
				sapper([-0.22, 0, 0.3], -16),
			],
		},
		{
			muzzle: [0, 0.5, 0],
			pieces: [
				vines([0.18, 0, -0.18], 0.7),
				vines([-0.24, 0, -0.04], 0.6, 80),
				vines([0.02, 0, 0.18], 0.44, 150),
				sapper([0.34, 0, 0.26], 14),
				sapper([-0.34, 0, 0.3], -16),
				sapper([0, 0.02, 0.44], 0, 0.38),
			],
		},
	],
};

/** The parts of a model that are only a beam, a glow or clear glass in the
 * game. */
export const HIDDEN_PARTS = /laser|urinejar_glass/i;

/** The parts the game shows through glass: without it they are solid. */
export const SOLID_PARTS = /urinejar_urine/i;

/* --------------------------------- robots --------------------------------- */

/** What a robot fires at a crop. */
export type RobotShot =
	| "bullets"
	| "flames"
	| "grenade"
	| "rocket"
	| "sniper"
	| "syringe";

export interface RobotLook {
	/** The pieces it breaks into, under models/bots/gibs. */
	gibs: readonly string[];
	/** How fast its legs go at its usual pace, 1 as in the game. */
	pace: number;
	/** Its size, 1 as in the game. */
	scale: number;
	shot: RobotShot;
	spec: RobotSpec;
}

/** The size of a robot next to the crops, 1 as in the game. */
const SIZE = 0.72;

const RUN = "run_primary";
const STAND = "stand_primary";
export const ROBOT_CLIPS = { run: RUN, stand: STAND } as const;

const parts = (bot: string, names: readonly string[]) =>
	names.map((name) => `bots/gibs/${bot}_gib_${name}`);

const robotLook = (
	cls: RobotSpec["cls"],
	weapon: string,
	look: Pick<RobotLook, "gibs" | "pace" | "shot"> & { giant?: number }
): RobotLook => ({
	gibs: look.gibs,
	pace: look.pace,
	scale: SIZE * (look.giant ?? 1),
	shot: look.shot,
	spec: {
		clips: [STAND, RUN],
		cls,
		giant: look.giant !== undefined,
		team: "blu",
		weapon: `weapons/c_models/${weapon}`,
	},
});

export const ROBOT_LOOKS: Readonly<Record<DefenceRobotId, RobotLook>> = {
	demoman: robotLook("demoman", "c_grenadelauncher/c_grenadelauncher", {
		gibs: parts("demobot", ["head", "arm1", "arm2", "leg1", "leg2", "pelvis"]),
		pace: 0.6,
		shot: "grenade",
	}),
	giant: robotLook("heavy", "c_minigun/c_minigun", {
		giant: 1.5,
		gibs: parts("heavybot", [
			"boss_head",
			"boss_chest",
			"boss_arm",
			"boss_arm2",
			"boss_leg",
			"boss_leg2",
			"boss_pelvis",
		]),
		pace: 0.4,
		shot: "bullets",
	}),
	heavy: robotLook("heavy", "c_minigun/c_minigun", {
		gibs: parts("heavybot", ["head", "chest", "arm", "arm2", "leg", "pelvis"]),
		pace: 0.5,
		shot: "bullets",
	}),
	medic: robotLook("medic", "c_syringegun/c_syringegun", {
		gibs: [
			"bots/gibs/medicbot_gib_head",
			...parts("scoutbot", ["chest", "arm1", "leg1", "leg2"]),
		],
		pace: 0.65,
		shot: "syringe",
	}),
	pyro: robotLook("pyro", "c_flamethrower/c_flamethrower", {
		gibs: parts("pyrobot", ["head", "chest", "arm1", "arm2", "leg", "pelvis"]),
		pace: 0.7,
		shot: "flames",
	}),
	scout: robotLook("scout", "c_scattergun", {
		gibs: parts("scoutbot", ["head", "chest", "arm1", "arm2", "leg1", "leg2"]),
		pace: 0.95,
		shot: "bullets",
	}),
	sniper: robotLook("sniper", "c_sniperrifle/c_sniperrifle", {
		gibs: [
			"bots/gibs/sniperbot_gib_head",
			...parts("scoutbot", ["chest", "arm2", "leg1", "leg2"]),
		],
		pace: 0.6,
		shot: "sniper",
	}),
	soldier: robotLook("soldier", "c_rocketlauncher/c_rocketlauncher", {
		gibs: parts("soldierbot", [
			"head",
			"chest",
			"arm1",
			"arm2",
			"leg1",
			"leg2",
		]),
		pace: 0.6,
		shot: "rocket",
	}),
};

/** The robots of the next wave, waiting at the way in: how many show, where
 * the first of a lane stands (in the rules' units) and how far apart. */
export const DEFENCE_QUEUE = {
	apart: 720,
	first: 8650,
	perLane: 3,
	total: { desk: 12, phone: 6 },
} as const;

/** What flies through the air on the field. */
export const FLYING = {
	bomb: "weapons/w_models/w_grenade_grenadelauncher",
	jar: "weapons/c_models/urinejar",
	rocket: "weapons/w_models/w_rocket",
	scrap: "items/currencypack_medium",
} as const;

/** The pieces of a Payload Pumpkin that blew up. */
export const PUMPKIN_PIECES = [1, 2, 3, 4].map(
	(n) => `props_halloween/pumpkin_explode_jib0${n}`
);

/* ---------------------------------- land ---------------------------------- */

/** The barn at the end of the lanes: Harvest's own, from its skybox. */
export const DEFENCE_BARN = {
	at: [-2.42, 0, 3.6],
	height: 3,
	model: "props_skybox/farm_barn",
	turn: 90,
} as const satisfies FarmPiece;

/** What lies in front of the barn once it lost this many hits. */
export const BARN_DEBRIS: readonly (FarmPiece & { from: number })[] = [
	{
		at: [-0.45, 0, 6.6],
		from: 1,
		height: 0.4,
		model: "props_farm/wood_pile",
		turn: 40,
	},
	{
		at: [-0.5, 0, 0.7],
		from: 3,
		height: 0.42,
		model: "props_farm/wood_pile",
		turn: -20,
	},
];

/** The sign the robots come in under, stretched over all five lanes, behind
 * the ones that wait so its beam hides none of them: its height and its width
 * across the lanes, in metres. */
export const DEFENCE_GATE = {
	at: [12.9, 0, 3.75] as Vec,
	height: 3,
	model: "props_farm/gate_sign001",
	width: 8.1,
} as const;

/** The yard round the field. */
export const DEFENCE_YARD: readonly FarmPiece[] = [
	{
		at: [-0.9, 0, 9],
		height: 0.42,
		model: "props_farm/haypile001",
		turn: 20,
	},
	{
		at: [13.1, 0, -1.3],
		height: 0.5,
		model: "props_farm/haypile001",
		turn: -40,
	},
	{
		at: [-1.4, 0, 8.7],
		height: 0.95,
		model: "props_farm/wooden_barrel",
	},
];

/** Every model the field asks for, but the robots themselves (robotModelUrl
 * in @hype/tf-stage). The asset tests hold them against the served files. */
export function defenceModels(): string[] {
	const all = new Set<string>([
		DEFENCE_BARN.model,
		DEFENCE_GATE.model,
		...Object.values(FLYING),
		...PUMPKIN_PIECES,
	]);
	const pieces = [
		...BARN_DEBRIS,
		...DEFENCE_YARD,
		...Object.values(CROP_LOOKS).flatMap((levels) =>
			levels.flatMap((look) => look.pieces)
		),
	];
	for (const { model } of pieces) {
		all.add(model);
	}
	for (const { gibs, spec } of Object.values(ROBOT_LOOKS)) {
		for (const gib of gibs) {
			all.add(gib);
		}
		if (spec.weapon) {
			all.add(spec.weapon);
		}
	}
	return [...all].sort();
}
