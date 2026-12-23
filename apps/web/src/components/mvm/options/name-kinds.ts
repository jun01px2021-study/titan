// What the pickers of names say (#1618), and which keys of a mission file
// hold a name rather than free text.

import type { KeyInfo, KeyType } from "@hype/contracts/mvm/catalog/keys";

import type { NameKind } from "@/lib/mvm/names/own";

interface KindText {
	/** What a name that is not in the list means. */
	missing: string;
	placeholder: string;
	title: string;
}

export const KIND_TEXT: Readonly<Record<NameKind, KindText>> = {
	entity: {
		missing:
			"Not a name this mission or the list for the map has. It works when the map has an object by it.",
		placeholder: "wave_start_relay, boss…",
		title: "Map objects",
	},
	entityClass: {
		missing: "Not in TF2's list of map objects.",
		placeholder: "logic_relay, prop…",
		title: "Kinds of map object",
	},
	icon: {
		missing:
			"Not in the list of icons. It shows only when the map or the server has it.",
		placeholder: "Soldier crit, giant…",
		title: "Wave bar icons",
	},
	input: {
		missing: "Not an order in the list. An object skips an order it lacks.",
		placeholder: "Trigger, Enable…",
		title: "Orders",
	},
	model: {
		missing:
			"Not one of TF2's models in the list. It shows only when the map or the server has it.",
		placeholder: "Tank, robot, crate…",
		title: "Models",
	},
	particle: {
		missing:
			"Not one of TF2's effects in the list. It shows only when the map has it.",
		placeholder: "Fire, confetti, lightning…",
		title: "Effects",
	},
	path: {
		missing:
			"Not a tank path in the list for this map. Without one the tank does not move.",
		placeholder: "tank_path_a…",
		title: "Tank paths",
	},
	pointTemplate: {
		missing: "This mission has no point template by this name.",
		placeholder: "Search",
		title: "Point templates",
	},
	robotPreset: {
		missing: "No robot of this mission has a setup by this name.",
		placeholder: "Search",
		title: "Robot setups",
	},
	sound: {
		missing:
			"Not one of TF2's sounds in the list. It plays only when the map or the server has it.",
		placeholder: "Siren, boss warning, music…",
		title: "Sounds",
	},
	spawnpoint: {
		missing:
			"Not a spawn point in the list for this map. Robots only come from points the map or the mission has.",
		placeholder: "spawnbot…",
		title: "Spawn points",
	},
	squad: {
		missing: "This mission has no squad by this name.",
		placeholder: "Search",
		title: "Squads",
	},
	tag: {
		missing:
			"Not a tag in the list. It works when the map or the mission looks for it.",
		placeholder: "bot_giant, nav_prefer…",
		title: "Tags",
	},
	template: {
		missing:
			"Not a template of this mission or of TF2's files. It works when a robot file on the server has it.",
		placeholder: "Giant soldier, bonk scout…",
		title: "Templates",
	},
	weaponClass: {
		missing: "Not in TF2's list of item classes.",
		placeholder: "tf_weapon_minigun…",
		title: "Item classes",
	},
};

const BY_TYPE: Partial<Record<KeyType, NameKind>> = {
	entity: "entity",
	icon: "icon",
	model: "model",
	particle: "particle",
	pointTemplate: "pointTemplate",
	robotPreset: "robotPreset",
	sound: "sound",
	soundscript: "sound",
	spawnpoint: "spawnpoint",
	template: "template",
};

/** Keys whose name says more than their type. */
const BY_KEY: Readonly<Record<string, NameKind>> = {
	action: "input",
	aimtarget: "entity",
	classname: "weaponClass",
	ignorebotswithtag: "tag",
	input: "input",
	startingpathtracknode: "path",
	tag: "tag",
	target: "entity",
	template: "template",
	track: "path",
	waitforalldead: "squad",
	waitforallspawned: "squad",
};

/** The list one half of a pair is in, null for free text and numbers. */
export const pairKindOf = (type: string): NameKind | null =>
	type === "sound" || type === "particle" ? type : null;

/** The list a key's name is in, null for a key of free text. */
export function nameKindOf(info: KeyInfo): NameKind | null {
	if (info.type !== "text" && info.type !== "entity") {
		return BY_TYPE[info.type] ?? null;
	}
	const key = info.key.toLowerCase();
	// A map object's own class, not the class of a weapon.
	if (key === "classname" && info.group === "template") {
		return "entityClass";
	}
	return BY_KEY[key] ?? BY_TYPE[info.type] ?? null;
}
