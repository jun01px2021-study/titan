// The nine TF2 classes and how the stage stands each one. The class list
// itself is @hype/tf-equipped's, shared with the Steam backpack reader.

import { TF_CLASSES, type TfClass } from "@hype/tf-equipped";

export function isTfClass(value: string): value is TfClass {
	return (TF_CLASSES as readonly string[]).includes(value);
}

/** How tall each class stands next to the others, a Medic being 1. */
export const CLASS_HEIGHTS: Readonly<Record<TfClass, number>> = {
	demoman: 0.97,
	engineer: 0.9,
	heavy: 1.07,
	medic: 1,
	pyro: 0.97,
	scout: 0.94,
	sniper: 1.02,
	soldier: 0.98,
	spy: 1,
};

/** The same for their robots, whose bones are the class's own. The Sniper's
 * robot model is measured lower over the same head, so it gets less here. */
export const ROBOT_HEIGHTS: Readonly<Record<TfClass, number>> = {
	...CLASS_HEIGHTS,
	sniper: 0.95,
};

/** The classes with a giant robot model of their own in TF2. */
export const GIANT_ROBOTS: ReadonlySet<TfClass> = new Set([
	"scout",
	"soldier",
	"demoman",
	"heavy",
	"pyro",
]);

/** Where the merc turns at rest: a three-quarter view, like TF2's loadout. */
export const STAGE_YAW = -0.42;

/** A class whose stand pose points the gun at the camera turns further, so
 * the weapon reads side-on as in TF2's loadout. */
export const CLASS_YAW: Partial<Readonly<Record<TfClass, number>>> = {
	heavy: -0.95,
};

/** The weapon slots a class stands for, in the order TF2's loadout picks the
 * one in the merc's hands. */
export const HELD_ORDER = ["primary", "secondary", "melee"] as const;

/** A weapon slot a merc can hold. */
export type HeldSlot = (typeof HELD_ORDER)[number];
