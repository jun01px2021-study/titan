// The names the mission at hand brings itself (#1618): what it defines, such
// as its templates and point templates, and what it uses already, so a picker
// has them first.

import { isKey, type KvNode } from "../keyvalues";
import type { Mission } from "../mission";
import { scheduleNodes } from "../pop-export";
import { templateFace } from "../templates";
import { type NameEntry, plainName } from "./entry";
import type { ListKind } from "./lists";

/** Kinds only the mission itself can name. */
type OwnKind = "pointTemplate" | "robotPreset" | "squad";
export type NameKind = ListKind | OwnKind;

/** One line of the mission: its key and the blocks around it, nearest first. */
interface Spot {
	key: string;
	name: string;
	/** Whether it opens a block, whose name `name` then is. */
	opens: boolean;
	up: readonly string[];
}

function* spots(
	nodes: readonly KvNode[],
	up: readonly string[] = []
): Generator<Spot> {
	for (const { key, value } of nodes) {
		const id = key.toLowerCase();
		if (typeof value === "string") {
			yield { key: id, name: value.trim(), opens: false, up };
		} else {
			yield { key: id, name: key, opens: true, up };
			yield* spots(value, [id, ...up]);
		}
	}
}

type Finder = (spot: Spot) => boolean;

/** A line with one of these keys. */
const line =
	(...keys: string[]): Finder =>
	({ key, opens }) =>
		!opens && keys.includes(key);

/** The name line of one of these blocks. */
const nameIn =
	(...blocks: string[]): Finder =>
	({ key, opens, up: [parent = ""] }) =>
		!opens && key === "name" && blocks.includes(parent);

/** Each block of a list: its name is the maker's. */
const blockIn =
	(list: string): Finder =>
	({ opens, up: [parent] }) =>
		opens && parent === list;

const never: Finder = () => false;

/** The lines that make a name. */
const DEFINES: Readonly<Record<NameKind, Finder>> = {
	entity: line("targetname"),
	entityClass: never,
	icon: never,
	input: never,
	model: never,
	particle: never,
	path: nameIn("extratankpath"),
	pointTemplate: blockIn("pointtemplates"),
	robotPreset: blockIn("eventchangeattributes"),
	sound: never,
	spawnpoint: nameIn("extraspawnpoint"),
	squad: nameIn("wavespawn"),
	tag: never,
	template: blockIn("templates"),
	weaponClass: never,
};

const inTemplates: Finder = ({ up }) => up.includes("pointtemplates");

const SOUND_FILE = /\.(?:mp3|wav)$/i;
/** A flag or a loudness, on a key that only talks about sounds. */
const NUMBER = /^-?[\d.]+$/;

const isParticle: Finder = ({ key, name, opens, up: [parent] }) =>
	!(opens || NUMBER.test(name)) &&
	(key.includes("particle") ||
		key === "effect_name" ||
		parent === "overrideparticles");

const isSound: Finder = ({ key, name, opens, up: [parent] }) =>
	!(opens || NUMBER.test(name)) &&
	(SOUND_FILE.test(name) ||
		key.includes("sound") ||
		parent === "overridesounds");

/** The lines that use one. */
const USES: Readonly<Record<NameKind, Finder>> = {
	entity: (spot) => line("target")(spot) && !inTemplates(spot),
	entityClass: (spot) => line("classname")(spot) && inTemplates(spot),
	icon: line("classicon"),
	input: line("action", "input"),
	model: ({ name, opens }) => !opens && name.toLowerCase().endsWith(".mdl"),
	particle: isParticle,
	path: line("startingpathtracknode"),
	pointTemplate: never,
	robotPreset: never,
	sound: isSound,
	spawnpoint: (spot) => line("where")(spot) && !inTemplates(spot),
	squad: never,
	tag: line("tag"),
	template: never,
	weaponClass: (spot) => line("classname")(spot) && !inTemplates(spot),
};

const GROUPS: Readonly<Record<NameKind, string>> = {
	entity: "logic",
	entityClass: "map",
	icon: "look",
	input: "script",
	model: "look",
	particle: "look",
	path: "tank",
	pointTemplate: "template",
	robotPreset: "logic",
	sound: "sound",
	spawnpoint: "spawn",
	squad: "wave",
	tag: "map",
	template: "template",
	weaponClass: "weapons",
};

export interface OwnNames {
	/** The names the mission makes, in lower case. */
	defined: ReadonlySet<string>;
	entries: readonly NameEntry[];
}

const HERE = "In this mission";

function read(mission: Mission, kind: NameKind): OwnNames {
	const defined = new Set<string>();
	const found = new Map<string, NameEntry>();
	for (const spot of spots(scheduleNodes(mission))) {
		const makes = DEFINES[kind](spot);
		if (spot.name && (makes || USES[kind](spot))) {
			const id = spot.name.toLowerCase();
			if (makes) {
				defined.add(id);
			}
			if (!found.has(id)) {
				found.set(id, {
					group: GROUPS[kind],
					label: plainName(spot.name),
					means: HERE,
					name: spot.name,
					own: true,
				});
			}
		}
	}
	return { defined, entries: [...found.values()] };
}

function ownTemplates({ templates }: Mission): OwnNames {
	return {
		defined: new Set(templates.map(({ key }) => key.toLowerCase())),
		entries: templates.map((node) => {
			const face = templateFace(node, templates);
			return {
				face,
				group: GROUPS.template,
				label: face.label,
				means: HERE,
				name: node.key,
				own: true,
			};
		}),
	};
}

/** Every field with a name asks for these, so each mission is read once. */
const READ = new WeakMap<Mission, Map<NameKind, OwnNames>>();

export function ownNames(mission: Mission, kind: NameKind): OwnNames {
	const known = READ.get(mission) ?? new Map<NameKind, OwnNames>();
	READ.set(mission, known);
	const before = known.get(kind);
	if (before) {
		return before;
	}
	const names =
		kind === "template" ? ownTemplates(mission) : read(mission, kind);
	known.set(kind, names);
	return names;
}

const RELAY = /relay/i;

/** The kind of map object a target is, "" when nothing tells. */
export function classOfTarget(mission: Mission, target: string): string {
	const name = target.trim().toLowerCase();
	if (name === "!activator") {
		return "player";
	}
	const lists = mission.extra.filter((node) => isKey(node, "PointTemplates"));
	const objects = lists
		.flatMap(childrenOf)
		.flatMap(childrenOf)
		.filter((node) => Array.isArray(node.value));
	const own = objects.find((object) =>
		childrenOf(object).some(
			(node) =>
				isKey(node, "targetname") &&
				typeof node.value === "string" &&
				node.value.trim().toLowerCase() === name
		)
	);
	const named = own && childrenOf(own).find((node) => isKey(node, "classname"));
	if (own) {
		return typeof named?.value === "string"
			? named.value.trim().toLowerCase()
			: own.key.toLowerCase();
	}
	return RELAY.test(name) ? "logic_relay" : "";
}

function childrenOf(node: KvNode): readonly KvNode[] {
	return Array.isArray(node.value) ? node.value : [];
}
