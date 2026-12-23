// The themes of a rolled mission (#1660): which robots come, and how often one
// against another.

import { CROWD, GIANTS, type Unit } from "./cast";

type CrowdId = keyof typeof CROWD;
type GiantId = keyof typeof GIANTS;
/** Which one, and how often against the others. */
type Shares<T> = readonly (readonly [T, number])[];

interface ThemeNeeds {
	/** Shifts how many giants and tanks come against small robots. */
	big?: number;
	/** Those that make a good boss to end on. */
	bosses: Shares<GiantId>;
	crowd: Shares<CrowdId>;
	giants: Shares<GiantId>;
	/** Keep coming in the background. */
	helpers: Shares<CrowdId>;
}

const THEME_NEEDS = {
	mixed: {
		bosses: [
			["deflectors", 3],
			["critSoldiers", 2],
			["barrage", 2],
			["burstDemos", 1],
		],
		crowd: [
			["scouts", 4],
			["soldiers", 4],
			["pyros", 4],
			["demos", 3],
			["heavies", 3],
			["mix", 2],
			["meleeScouts", 2],
			["demoknights", 2],
			["fists", 2],
			["boxers", 2],
			["bowmen", 1],
			["flarePyros", 1],
			["soldierMedics", 2],
			["heavyMedics", 2],
			["fanScouts", 1],
			["buffSquad", 2],
			["samurai", 1],
			["critPyros", 1],
			["burstDemos", 1],
		],
		giants: [
			["scouts", 2],
			["soldiers", 4],
			["pyros", 3],
			["demos", 3],
			["heavies", 3],
			["heavyMedics", 2],
			["rapidSoldiers", 2],
			["critSoldiers", 2],
			["knights", 1],
			["baseballScouts", 1],
			["deflectors", 2],
			["uberTrain", 1],
			["critTwins", 1],
		],
		helpers: [
			["scouts", 3],
			["pyros", 2],
			["snipers", 2],
			["spies", 2],
			["meleeScouts", 1],
		],
	},
	speed: {
		bosses: [
			["armoredScouts", 3],
			["scouts", 1],
			["boxers", 1],
		],
		crowd: [
			["scouts", 4],
			["meleeScouts", 3],
			["bonkScouts", 3],
			["sandmen", 3],
			["fanScouts", 3],
			["jumpingScouts", 3],
			["fastBoxers", 2],
			["demoknights", 2],
			["samurai", 2],
			["pyros", 1],
		],
		giants: [
			["scouts", 4],
			["fastScouts", 4],
			["baseballScouts", 3],
			["jumpingScouts", 3],
			["armoredScouts", 3],
			["knights", 1],
		],
		helpers: [
			["scouts", 3],
			["meleeScouts", 3],
			["bonkScouts", 1],
		],
	},
	blasts: {
		bosses: [
			["barrage", 3],
			["burstDemos", 3],
			["critSoldiers", 2],
			["blackBox", 1],
		],
		crowd: [
			["soldiers", 5],
			["demos", 5],
			["flarePyros", 1],
			["soldierMedics", 3],
			["demoMedics", 3],
			["buffSoldiers", 2],
			["buffSquad", 3],
			["conchSquad", 2],
			["burstDemos", 3],
			["rocketPushers", 2],
		],
		giants: [
			["soldiers", 4],
			["demos", 4],
			["rapidSoldiers", 3],
			["critSoldiers", 2],
			["buffSoldiers", 2],
			["blackBox", 2],
			["barrage", 2],
			["burstDemos", 2],
			["critTwins", 2],
			["uberTrain", 1],
		],
		helpers: [
			["soldiers", 2],
			["demos", 2],
			["scouts", 1],
		],
	},
	fire: {
		bosses: [
			["pushers", 2],
			["flarePyros", 3],
			["pyros", 1],
		],
		crowd: [
			["pyros", 5],
			["flarePyros", 4],
			["mittens", 1],
			["pyroMedics", 3],
			["critPyros", 3],
			["scouts", 1],
			["heavies", 1],
		],
		giants: [
			["pyros", 5],
			["flarePyros", 4],
			["pushers", 3],
			["heavyMedics", 1],
		],
		helpers: [
			["pyros", 3],
			["flarePyros", 2],
			["spies", 1],
		],
	},
	melee: {
		bosses: [
			["boxers", 3],
			["knights", 2],
		],
		crowd: [
			["meleeScouts", 4],
			["mittens", 2],
			["sandmen", 2],
			["demoknights", 4],
			["boxers", 3],
			["fastBoxers", 3],
			["fists", 4],
			["knightMedics", 2],
			["samurai", 3],
			["pushers", 2],
		],
		giants: [
			["fastScouts", 3],
			["knights", 4],
			["boxers", 4],
			["baseballScouts", 3],
			["armoredScouts", 2],
		],
		helpers: [
			["meleeScouts", 3],
			["mittens", 2],
			["spies", 1],
		],
	},
	medics: {
		bosses: [
			["deflectors", 3],
			["critSoldiers", 2],
		],
		crowd: [
			["soldierMedics", 4],
			["heavyMedics", 4],
			["pyroMedics", 4],
			["demoMedics", 4],
			["knightMedics", 3],
			["conchSquad", 1],
			["scouts", 2],
			["pyros", 1],
			["soldiers", 1],
		],
		giants: [
			["heavyMedics", 5],
			["uberTrain", 4],
			["soldiers", 2],
			["pyros", 1],
			["heavies", 1],
		],
		helpers: [
			["medics", 3],
			["scouts", 2],
			["snipers", 1],
		],
	},
	giants: {
		big: 1.6,
		bosses: [
			["deflectors", 3],
			["barrage", 2],
			["critSoldiers", 2],
			["burstDemos", 2],
			["boxers", 1],
		],
		crowd: [
			["scouts", 4],
			["soldiers", 3],
			["pyros", 3],
			["demos", 2],
			["meleeScouts", 2],
			["mix", 2],
			["heavies", 2],
			["fists", 2],
			["demoknights", 2],
		],
		giants: [
			["scouts", 3],
			["soldiers", 4],
			["pyros", 4],
			["demos", 3],
			["heavies", 3],
			["heavyMedics", 3],
			["rapidSoldiers", 2],
			["critSoldiers", 2],
			["buffSoldiers", 2],
			["shotgunHeavies", 2],
			["knights", 2],
			["boxers", 1],
			["deflectors", 2],
			["uberTrain", 2],
			["critTwins", 2],
		],
		helpers: [
			["scouts", 3],
			["pyros", 2],
			["meleeScouts", 2],
		],
	},
} satisfies Record<string, ThemeNeeds>;

export type ThemeId = keyof typeof THEME_NEEDS;

export const THEMES = [
	{ id: "mixed", name: "Mixed" },
	{ id: "speed", name: "Speed" },
	{ id: "blasts", name: "Explosions" },
	{ id: "fire", name: "Fire" },
	{ id: "melee", name: "Melee" },
	{ id: "medics", name: "Medics" },
	{ id: "giants", name: "Giants" },
] as const satisfies readonly { id: ThemeId; name: string }[];

/** A unit and how often it comes. */
export interface Share {
	unit: Unit;
	weight: number;
}

export interface Theme {
	big: number;
	bosses: readonly Share[];
	crowd: readonly Share[];
	giants: readonly Share[];
	helpers: readonly Share[];
}

const sharesOf = <T extends string>(
	units: Readonly<Record<T, Unit>>,
	shares: Shares<T>
): Share[] => shares.map(([id, weight]) => ({ unit: units[id], weight }));

export function themeOf(id: ThemeId): Theme {
	const needs: ThemeNeeds = THEME_NEEDS[id];
	return {
		big: needs.big ?? 1,
		bosses: sharesOf(GIANTS, needs.bosses),
		crowd: sharesOf(CROWD, needs.crowd),
		giants: sharesOf(GIANTS, needs.giants),
		helpers: sharesOf(CROWD, needs.helpers),
	};
}

/**
 * Those that fit a wave this hard. An easy wave still has `least` to pick
 * from: the easiest of them.
 */
export function fitting(
	shares: readonly Share[],
	hard: number,
	least: number
): readonly Share[] {
	const fit = shares.filter(({ unit: { from: needs } }) => needs <= hard);
	return fit.length >= least
		? fit
		: [...shares].sort((a, b) => a.unit.from - b.unit.from).slice(0, least);
}
