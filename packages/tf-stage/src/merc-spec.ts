// What a page hands the merc stage, and what the stage tells it back: who
// stands there, in what, and as which robot. merc-stage.ts draws it.

import type { TfClass } from "@hype/tf-equipped";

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
	/** How far down the canvas, 0 to 1, the top of the same robot at normal
	 * size is; null for one of normal size. */
	normalTop: number | null;
	/** The robot he is; null for the class himself, also when he stands in for
	 * a robot that did not load. */
	robot: MercRobot | null;
}

export interface MercSpec {
	/** One of TF2's animations by name ("kazotsky_kick"), in place of the
	 * pose: played, or held at a moment from 0 to 1 of its length. His hands
	 * are empty where TF2's are. A class without it stands in his pose.
	 * `taunt` is for the clip of a taunt item (taunt-clips.ts): TF2 puts the
	 * weapon away in all of those, the camera stands back for raised arms and
	 * kicks, and a stage that holds still shows a moment of it. */
	act?: { clip: string; hold?: number; taunt?: boolean };
	cls: TfClass;
	/** Items to put on, by TF2 model path or with paint and body groups. */
	items?: readonly (string | StageItem)[];
	/** The slot of the weapon in the merc's hands (primary, secondary,
	 * melee...), for its stand pose; or "idle" or "proud" to play the class
	 * model's own clip. "primary" by default. */
	pose?: MercPose;
	/** Shows his robot, RED only. When its model or his stand pose does not
	 * load, the class stands there at his normal size (onFigure tells). */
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
