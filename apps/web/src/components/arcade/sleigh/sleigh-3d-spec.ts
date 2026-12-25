/**
 * Smissmas Sleigh Run in 3D: what everything on the route is made of. Every
 * piece is a TF2 model converted from the game files (tools/tf-assets) and
 * served with the others under /assets/tf (no three.js here). Sources:
 * ART-CREDITS.md.
 */
import type { RobotSpec } from "@hype/tf-stage";

/* --------------------------------- houses --------------------------------- */

export interface HouseLook {
	/** Metres from the snow to the ridge. */
	height: number;
	model: string;
	/** Stands under a chimney: its roof is wide enough. */
	roof: boolean;
	/** Stretches it, so a tower is no taller than the street allows. */
	wide: number;
}

/** Wutville's crooked houses. */
export const HOUSES: readonly HouseLook[] = [
	{ height: 13, model: "props_xmas/house01", roof: true, wide: 12 },
	{ height: 13.5, model: "props_xmas/house02", roof: true, wide: 12 },
	{ height: 11, model: "props_xmas/barn05", roof: true, wide: 12 },
	{ height: 12, model: "props_xmas/barn03", roof: false, wide: 10 },
	{ height: 15, model: "props_xmas/barn02", roof: false, wide: 9 },
];

/** Colours laid over the houses' walls, so a street is not one house over and
 * over. */
export const HOUSE_TINTS = [
	0xff_ff_ff, 0xff_e3_cc, 0xe6_d6_ff, 0xcf_e4_ff, 0xff_cf_c4, 0xd9_ff_e6,
] as const;

export const PINE = "props_foliage/tree_pine_huge_snow";
export const CHIMNEY = "props_medieval/chimney001";
export const TOWER = "props_urban/urban_watertower01";
export const SENTRY = "buildables/sentry3";
export const SNOWMAN = "props_doublecross_snowy/snowman001";
export const BIG_TREE = "props_christmas/christmastree_large";
export const PRESENT = "props_christmas/present_small";
export const SACK = "items/tf_gift";
export const ROCKET = "weapons/w_models/w_rocket";
export const SLED = "props_trainyard/sled_cart_base_separate";
export const ANTLERS = "player/items/all_class/xms_antlers_scout";
export const JETPACK = "weapons/c_models/c_rocketpack/c_rocketpack";

/** How far below the chimneys' tops the snow of the street lies. */
export const GROUND = -13.5;

/** The tree at the end of the route: how high it is and where it stands. */
export const TREE = { ahead: 26, height: 34 } as const;

/* --------------------------------- robots --------------------------------- */

const RUN = "run_primary";
const STAND = "stand_primary";
export const CLIPS = { run: RUN, stand: STAND } as const;

const robot = (cls: RobotSpec["cls"], team: RobotSpec["team"]): RobotSpec => ({
	clips: [STAND, RUN],
	cls,
	giant: false,
	team,
	weapon: null,
});

/** The two that pull the sleigh, and the one that steals presents. */
export const REINDEER = robot("scout", "red");
export const THIEF = robot("pyro", "blu");

/** What a rammed thief breaks into. */
export const THIEF_GIBS = [
	"head",
	"chest",
	"arm1",
	"arm2",
	"leg",
	"pelvis",
].map((part) => `bots/gibs/pyrobot_gib_${part}`);

/** Every model the game asks for, but the robots themselves (robotModelUrl in
 * @hype/tf-stage). The asset tests hold them against the served files. */
export function sleighModels(): string[] {
	return [
		...HOUSES.map(({ model }) => model),
		...THIEF_GIBS,
		ANTLERS,
		BIG_TREE,
		CHIMNEY,
		JETPACK,
		PINE,
		PRESENT,
		ROCKET,
		SACK,
		SENTRY,
		SLED,
		SNOWMAN,
		TOWER,
	].sort();
}
