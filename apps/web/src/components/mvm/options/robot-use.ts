"use client";

// The robot whose options are being set (#1618): its class and what its class
// carries, in the words the attribute list uses, so a search shows first what
// works on it.

import type { TfClass } from "@hype/contracts/tf2-creations/common";
import { createContext, useContext } from "react";

const EVERY = ["primary", "secondary", "melee"] as const;
const NONE: readonly string[] = [];

const CARRIES: Readonly<Record<TfClass, readonly string[]>> = {
	demoman: ["demoman", "grenade", "sticky", "shield", "sword", ...EVERY],
	engineer: [
		"engineer",
		"shotgun",
		"wrench",
		"sentry",
		"dispenser",
		"teleporter",
		...EVERY,
	],
	heavy: ["heavy", "minigun", "shotgun", "food", ...EVERY],
	medic: ["medic", "medigun", "syringe", "crossbow", ...EVERY],
	pyro: ["pyro", "flamethrower", "airblast", "flare", "shotgun", ...EVERY],
	scout: ["scout", "scattergun", ...EVERY],
	sniper: ["sniper", "rifle", "bow", ...EVERY],
	soldier: ["soldier", "rocket", "shotgun", "banner", ...EVERY],
	spy: ["spy", "revolver", "knife", "sapper", "watch", ...EVERY],
};

/** What a robot of the class has, as the attribute list names it. */
export const robotUse = (cls: TfClass | null): readonly string[] =>
	cls ? CARRIES[cls] : NONE;

/** What the weapon in each slot of a class can be, in the same words. */
const IN_SLOT: Readonly<
	Record<TfClass, Readonly<Record<string, readonly string[]>>>
> = {
	demoman: {
		melee: ["melee", "sword"],
		primary: ["primary", "grenade"],
		secondary: ["secondary", "sticky", "shield"],
	},
	engineer: {
		building: ["sentry", "dispenser", "teleporter"],
		melee: ["melee", "wrench"],
		pda: ["sentry", "dispenser", "teleporter"],
		primary: ["primary", "shotgun"],
		secondary: ["secondary"],
	},
	heavy: {
		melee: ["melee"],
		primary: ["primary", "minigun"],
		secondary: ["secondary", "shotgun", "food"],
	},
	medic: {
		melee: ["melee"],
		primary: ["primary", "syringe", "crossbow"],
		secondary: ["secondary", "medigun"],
	},
	pyro: {
		melee: ["melee"],
		primary: ["primary", "flamethrower", "airblast"],
		secondary: ["secondary", "flare", "shotgun"],
	},
	scout: {
		melee: ["melee"],
		primary: ["primary", "scattergun"],
		secondary: ["secondary"],
	},
	sniper: {
		melee: ["melee"],
		primary: ["primary", "rifle", "bow"],
		secondary: ["secondary"],
	},
	soldier: {
		melee: ["melee"],
		primary: ["primary", "rocket"],
		secondary: ["secondary", "shotgun", "banner"],
	},
	spy: {
		building: ["sapper"],
		melee: ["melee", "knife"],
		pda2: ["watch"],
		secondary: ["secondary", "revolver"],
	},
};

/** What a weapon in this slot of the class is; the same list every time. */
export const weaponUse = (
	cls: TfClass | null,
	slot: string | null
): readonly string[] => (cls && slot ? (IN_SLOT[cls][slot] ?? NONE) : NONE);

const Use = createContext<readonly string[]>(NONE);

export const RobotUseProvider = Use.Provider;

export const useRobotUse = () => useContext(Use);

const Weapon = createContext<readonly string[]>(NONE);

/** Around the attributes of one weapon. */
export const WeaponUseProvider = Weapon.Provider;

export const useWeaponUse = () => useContext(Weapon);
