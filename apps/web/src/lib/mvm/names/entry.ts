// The names the Mission Maker's pickers offer (#1618): wave bar icons, spawn
// points, map objects and the like, each as one row of the shared search.

import type { RobotFace } from "../robots";

export interface NameEntry {
	/** The map objects that take this order. */
	classes?: readonly string[];
	face?: Pick<RobotFace, "giant" | "look">;
	/** The family its icon and colour come from. */
	group: string;
	/** The name in plain words. */
	label: string;
	means?: string;
	/** As a mission file writes it. */
	name: string;
	/** Whether the mission at hand has it. */
	own?: boolean;
	rafmod?: boolean;
	/** Whether one of titan.tf's missions uses it. */
	used?: boolean;
}

const FOLDERS = /^.*\//;
const FILE_TYPE = /\.(?:mdl|mp3|wav)$/i;
const CAMEL = /([a-z0-9])([A-Z])/g;
const GAPS = /[\s_.]+/g;

/** "soldier_giant" to "Soldier giant", "models/props/tree.mdl" to "Tree". */
export function plainName(name: string): string {
	const words = name
		.replace(FOLDERS, "")
		.replace(FILE_TYPE, "")
		.replace("$", "")
		.replace(CAMEL, "$1 $2")
		.replace(GAPS, " ")
		.trim()
		.toLowerCase();
	return words ? `${words.charAt(0).toUpperCase()}${words.slice(1)}` : name;
}

/** What the game reads off the front of a sound: how it plays, not its name. */
const SOUND_MARKS = /^[*#@<>^)}$!?|(]+/;
const BACKSLASH = /\\/g;

/** A name as the lists are compared: no case, one kind of slash. */
export const nameId = (name: string, isSound = false): string =>
	(isSound ? name.trim().replace(SOUND_MARKS, "") : name.trim())
		.replace(BACKSLASH, "/")
		.toLowerCase();

/** One line of a list: names with a space between, a + on the used ones. */
export const readLine = (
	line = ""
): Pick<NameEntry, "label" | "name" | "used">[] =>
	line
		.split(" ")
		.filter(Boolean)
		.map((word) => {
			const used = word.startsWith("+");
			const name = used ? word.slice(1) : word;
			return { label: plainName(name), name, used };
		});

const VERSION = /_(?:(?:final|rc|beta|alpha)\d*\w?|[abv]\d+\w?|\d+)$/;

/** "mvm_akure_rc2a" to "mvm_akure": the map without its version. */
function mapBase(map: string): string {
	const base = map.replace(VERSION, "");
	return base === map ? map : mapBase(base);
}

/** The map of the list that this one is, or is another version of. */
export function listedMap(
	map: string,
	listed: readonly string[]
): string | null {
	const name = map.trim().toLowerCase();
	if (!name || listed.includes(name)) {
		return name || null;
	}
	const base = mapBase(name);
	return listed.filter((other) => mapBase(other) === base).at(-1) ?? null;
}
