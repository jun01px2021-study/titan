// When a loadout changes by itself (#2024): a class takes the preset tied to it,
// another preset is taken at random, or the preset in use shuffles. Pure rules;
// the game tells the moments (services/game/items/loadout-moment.ts).
import {
	PRESET_MOMENTS,
	type PresetMoment,
} from "@hype/contracts/loadout-presets";

import type { PresetList } from "./list";

/** What the game tells: another class, or that a life of this kind starts. */
export type LoadoutMoment = PresetMoment | "class";

/** A map starts with a round, and a round with a spawn. */
const RANK: Record<PresetMoment, number> = { map: 3, round: 2, spawn: 1 };

/** Whether something set to `setting` happens at `when`. */
export const isDue = (
	setting: PresetMoment | null | undefined,
	when: LoadoutMoment
): boolean =>
	Boolean(setting) &&
	when !== "class" &&
	RANK[setting as PresetMoment] <= RANK[when];

export interface PresetChoice {
	/** The preset to go back to from one a class took by itself. */
	before: number | null;
	preset: number;
}

/**
 * The preset in use from this moment on. A class with a preset of its own takes
 * it, and the next class without one goes back to the preset from before. A
 * random preset is another one than now, and never in place of a class's own.
 */
export function presetForMoment(
	list: PresetList,
	current: number,
	{ classType, when }: { classType?: number; when: LoadoutMoment },
	random: (count: number) => number
): PresetChoice {
	const tied = list.presets.find(
		({ classes }) => classType !== undefined && classes.includes(classType)
	);
	if (when === "class") {
		if (!tied) {
			return { before: null, preset: list.before ?? current };
		}
		return tied.id === current
			? { before: list.before, preset: current }
			: { before: list.before ?? current, preset: tied.id };
	}
	const others = list.presets.filter(({ id }) => id !== current);
	if (tied || others.length === 0 || !isDue(list.randomPreset, when)) {
		return { before: list.before, preset: current };
	}
	return {
		before: null,
		preset: others[random(others.length)]?.id ?? current,
	};
}

/** The moments the game has to tell, or undefined when nothing waits for one. */
export function momentsOf(
	list: PresetList,
	preset: number,
	linked: boolean
): { class: boolean; when?: PresetMoment } | undefined {
	const own = list.presets.find(({ id }) => id === preset)?.shuffle?.when;
	const waiting = [own, linked ? null : list.randomPreset];
	const when = PRESET_MOMENTS.find((moment) => waiting.includes(moment));
	// A preset tied to the server (#169) goes before one tied to a class.
	const byClass =
		!linked &&
		(list.before !== null ||
			list.presets.some(({ classes }) => classes.length > 0));
	return when || byClass
		? { class: byClass, ...(when ? { when } : {}) }
		: undefined;
}
