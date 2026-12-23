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

const Use = createContext<readonly string[]>(NONE);

export const RobotUseProvider = Use.Provider;

export const useRobotUse = () => useContext(Use);
