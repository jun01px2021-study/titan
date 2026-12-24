// A class's robot of Mann vs. Machine, for any page that shows one: which
// model file it is, how tall it stands and what the merc stage needs to draw
// it. Nothing here knows the page. The file itself is loaded by the stage
// (StageCore.robotModel), once a stage.

import type { TfClass } from "@hype/tf-equipped";

import { DEFAULT_ASSET_BASE, robotModelUrl } from "./assets";
import { GIANT_ROBOTS, ROBOT_HEIGHTS } from "./classes";
import type { MercSpec } from "./merc-spec";
import type { TeamId } from "./team";

export interface RobotModel {
	/** TF2 has a giant model of the class. A giant of any other class is the
	 * normal model made bigger, as in the game. */
	hasGiant: boolean;
	/** How tall it stands at normal size, a Medic being 1. */
	height: number;
	url: string;
}

/** The model file of a class's robot; `giant` asks for the giant's own. */
export function robotModel(
	cls: TfClass,
	giant = false,
	base = DEFAULT_ASSET_BASE
): RobotModel {
	return {
		hasGiant: GIANT_ROBOTS.has(cls),
		height: ROBOT_HEIGHTS[cls],
		url: robotModelUrl(base, cls, giant),
	};
}

/** Sizes the stage's camera can frame; one outside is drawn at the nearest. */
const ROBOT_SCALE = { max: 10, min: 0.1 } as const;

/** What the merc stage draws for a robot: BLU, as the robots are. */
export function robotSpec({
	giant,
	scale,
	team = "blu",
	...look
}: Pick<MercSpec, "cls" | "items" | "pose" | "unusual"> & {
	giant: boolean;
	/** Times the size of a player. */
	scale: number;
	team?: TeamId;
}): MercSpec {
	return {
		...look,
		robot: {
			giant,
			scale: Math.min(ROBOT_SCALE.max, Math.max(ROBOT_SCALE.min, scale)),
		},
		team,
	};
}
