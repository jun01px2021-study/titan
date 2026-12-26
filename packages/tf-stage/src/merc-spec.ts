// What a page hands the merc stage, and what the stage tells it back: who
// stands there, in what, and as which robot. merc-stage.ts draws it.

import type { TfClass } from "@hype/tf-equipped";

import type { ActClips } from "./act-clip";
import type { BackItem } from "./back";
import type { StageItem } from "./dress";
import type { MercPose } from "./merc-build";
import type { TeamId } from "./team";
import type { UnusualEffectId } from "./unusual-ids";

/** A class's robot of Mann vs. Machine, in place of the class himself. */
export interface MercRobot {
	/** The giant's own model, for a class that has one. */
	giant: boolean;
	/** His size: 1 stands as tall as the class. */
	scale: number;
}

/** Who stands on the stage. */
export interface MercFigure {
	/** Whether all he was asked to wear and hold is on him; false when one of
	 * the models did not load, and he stands there without it. */
	complete: boolean;
	/** How far down the canvas, 0 to 1, the top of the same robot at normal
	 * size is; null for one of normal size. */
	normalTop: number | null;
	/** The robot he is; null for the class himself, also when he stands in for
	 * a robot that did not load. */
	robot: MercRobot | null;
}

export interface MercSpec {
	/** One of TF2's animations, or some in a row, in place of the pose:
	 * played, or held at a moment. His hands are empty where TF2's are. A
	 * class without it stands in his pose. */
	act?: ActClips;
	/** A thing on his back, as titan.tf's Backblings. Left out in the "head"
	 * view, and on a robot whose model has no place for it. */
	back?: BackItem;
	cls: TfClass;
	/** Items to put on, by TF2 model path or with paint and body groups. */
	items?: readonly (string | StageItem)[];
	/** The slot of the weapon in the merc's hands (primary, secondary,
	 * melee...), for its stand pose; or "idle" or "proud" to play the class
	 * model's own clip. "primary" by default. */
	pose?: MercPose;
	/** Shows his robot, in the team's skin too. When its model or his stand
	 * pose does not load, the class stands there at his normal size (onFigure
	 * tells). */
	robot?: MercRobot;
	/** The team whose skin he and his items wear; RED by default. */
	team?: TeamId;
	/** An unusual effect over the head, by id or by TF2's particle id. */
	unusual?: UnusualEffectId | number;
	/** "head" shows the head alone, cut off below the jaw with what is worn
	 * on it, holding still (head-view.ts). The whole merc by default. */
	view?: "full" | "head";
	/** Radians about the upright; the loadout's three-quarter view by
	 * default. */
	yaw?: number;
}
