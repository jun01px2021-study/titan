// Picking a robot in the Mission Maker (#1303): what a pick puts in a squad,
// what it keeps of the robot that stood there, and the files TF2's own robots
// need to be read from.

import type { KvNode } from "./keyvalues";
import {
	type Bot,
	type BotClass,
	type Mission,
	newBot,
	type Spawner,
	STOCK_BASES,
} from "./mission";
import { classOf, READY_ROBOTS } from "./robots";
import type { Single } from "./squad";

/** A plain robot of a class. */
export const classBot = (botClass: BotClass): Bot => ({
	...newBot(),
	botClass,
});

/** A robot that is whatever its template says. */
export const templateBot = (template: string): Bot => ({
	...newBot(),
	botClass: "",
	skill: "",
	template,
});

/**
 * The picked robot in the place of another. One of the same class keeps the
 * weapons, hats and numbers that were set; another class starts clean.
 */
export function swapRobot(
	old: Single,
	pick: Single,
	templates: readonly KvNode[] = []
): Single {
	const same =
		old.kind === "bot" &&
		pick.kind === "bot" &&
		classOf(old, templates) === classOf(pick, templates);
	if (!same) {
		return { ...pick, id: old.id };
	}
	return {
		...old,
		botClass: pick.botClass,
		skill: old.skill || pick.skill,
		template: pick.template,
	};
}

const READY_NAMES = new Set(
	READY_ROBOTS.map((robot) => robot.template.toLowerCase())
);

function collect(nodes: readonly KvNode[], into: Set<string>) {
	for (const { key, value } of nodes) {
		if (Array.isArray(value)) {
			collect(value, into);
		} else if (key.toLowerCase() === "template") {
			into.add(value.trim().toLowerCase());
		}
	}
}

/** The robots of TF2's own files the mission sends and does not define. */
function stockTemplates(mission: Mission): Set<string> {
	const named = new Set<string>();
	const read = (spawner: Spawner | null) => {
		if (spawner?.kind === "bot") {
			named.add(spawner.template.trim().toLowerCase());
		} else if (spawner?.kind === "raw") {
			collect([spawner.node], named);
		}
	};
	for (const spawn of mission.waves.flatMap((wave) => wave.spawns)) {
		read(spawn.spawner);
	}
	for (const entry of mission.missions) {
		read(entry.spawner);
	}
	for (const own of mission.templates) {
		named.delete(own.key.toLowerCase());
	}
	return new Set([...named].filter((name) => READY_NAMES.has(name)));
}

/**
 * The changed mission, with TF2's template files back in its #base lines when
 * the change sends a robot from them that was not sent before.
 */
export function withStockBases(before: Mission, after: Mission): Mission {
	const missing = STOCK_BASES.filter((base) => !after.bases.includes(base));
	if (missing.length === 0) {
		return after;
	}
	const had = stockTemplates(before);
	const added = [...stockTemplates(after)].some((name) => !had.has(name));
	return added ? { ...after, bases: [...missing, ...after.bases] } : after;
}
