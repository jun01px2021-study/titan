// The parts of a popfile the Mission Maker has fields for (#919), read key by
// key: what every block shares, and the robots and tanks. ./pop-import reads
// the mission around them.

import { childText, isKey, type KvNode } from "./keyvalues";
import {
	type AttributeRow,
	BEHAVIORS,
	BOT_ATTRIBUTES,
	BOT_CLASSES,
	type Bot,
	type ItemAttributes,
	newBot,
	newId,
	newTank,
	SKILLS,
	type Spawner,
	type Tank,
	WEAPON_RESTRICTIONS,
} from "./mission";
import { type HasNotes, keepNote, notesOf } from "./pop-notes";

/** Takes a node into the document, or answers false to keep it as written. */
export type Reader<T> = (target: T, node: KvNode) => boolean;

export const text = (node: KvNode): string | null =>
	typeof node.value === "string" ? node.value : null;

export const children = (node: KvNode): KvNode[] | null =>
	Array.isArray(node.value) ? node.value : null;

/** A value of `list` matched in any case, written as the list writes it. */
export function oneOf<T extends string>(
	list: readonly T[],
	value: string
): T | null {
	const lower = value.trim().toLowerCase();
	return list.find((entry) => entry.toLowerCase() === lower) ?? null;
}

/** A class by its name in any case; Valve writes the Heavy both ways. */
const classNamed = (value: string) =>
	value.trim().toLowerCase() === "heavy"
		? "Heavyweapons"
		: oneOf(BOT_CLASSES, value);

export const isOn = (value: string) =>
	!["", "0", "no", "false"].includes(value.trim().toLowerCase());

/** The keys of `T` that hold text. */
type TextKey<T> = {
	[K in keyof T]-?: T[K] extends string ? K : never;
}[keyof T];

/** Readers that set one text field of `T`: any text, or one of a list. */
export function fields<T extends object>() {
	const set =
		(key: TextKey<T>, pick: (value: string) => string | null): Reader<T> =>
		(target, node) => {
			const value = pick(text(node) ?? "");
			if (value === null || text(node) === null) {
				return false;
			}
			Object.assign(target, { [key]: value });
			return true;
		};
	return {
		list: (key: TextKey<T>, list: readonly string[]) =>
			set(key, (value) => oneOf(list, value)),
		picked: set,
		text: (key: TextKey<T>) => set(key, (value) => value),
	};
}

const botField = fields<Bot>();
const tankField = fields<Tank>();

/**
 * Name/value rows from a block of plain pairs; null when it holds a block, or
 * a pair only some games read.
 */
function rows(nodes: readonly KvNode[]): AttributeRow[] | null {
	const out: AttributeRow[] = [];
	for (const node of nodes) {
		const value = text(node);
		if (value === null || node.when) {
			return null;
		}
		const { key: name, note } = node;
		out.push({ id: newId(), name, value, ...(note ? { note } : {}) });
	}
	return out;
}

/** Blocks that become a part of their own, with their comments and condition. */
const OWN_NOTES = new Set([
	"itemattributes",
	"mission",
	"mob",
	"randomchoice",
	"sentrygun",
	"squad",
	"tank",
	"tfbot",
	"wave",
	"wavespawn",
]);

/**
 * Runs each node through its reader; the rest goes to `extra`, as does a key
 * with a condition, which no field can hold.
 */
export function readInto<T extends HasNotes & { extra: KvNode[] }>(
	target: T,
	nodes: readonly KvNode[],
	readers: Readonly<Record<string, Reader<T>>>
): T {
	for (const node of nodes) {
		// Own keys only: a key named __proto__ would find an object.
		const key = node.key.toLowerCase();
		const reader = Object.hasOwn(readers, key) ? readers[key] : undefined;
		const isPart = OWN_NOTES.has(key);
		if ((node.when && !isPart) || !reader?.(target, node)) {
			target.extra.push(node);
		} else if (!isPart) {
			keepNote(target, node);
		}
	}
	return target;
}

const BOT_READERS: Record<string, Reader<Bot>> = {
	attributes: (bot, node) => {
		const value = oneOf(BOT_ATTRIBUTES, text(node) ?? "");
		if (value === null || bot.attributes.includes(value)) {
			return false;
		}
		bot.attributes.push(value);
		return true;
	},
	behaviormodifiers: botField.list("behavior", BEHAVIORS),
	characterattributes: (bot, node) => {
		const nodes = children(node);
		const read = nodes ? rows(nodes) : null;
		if (!read) {
			return false;
		}
		bot.characterAttributes.push(...read);
		return true;
	},
	class: botField.picked("botClass", classNamed),
	classicon: botField.text("classIcon"),
	health: botField.text("health"),
	item: (bot, node) => {
		const value = text(node);
		if (value === null) {
			return false;
		}
		bot.items.push(value);
		return true;
	},
	itemattributes: (bot, node) => {
		const nodes = children(node) ?? [];
		const item = childText(nodes, "ItemName");
		const [named, ...more] = nodes.filter((child) => isKey(child, "ItemName"));
		const read = rows(nodes.filter((child) => !isKey(child, "ItemName")));
		if (!(item && named && read) || named.when || more.length > 0) {
			return false;
		}
		const entry: ItemAttributes = {
			attributes: read,
			id: newId(),
			item,
			...notesOf(node),
		};
		keepNote(entry, named);
		bot.itemAttributes.push(entry);
		return true;
	},
	name: botField.text("name"),
	scale: botField.text("scale"),
	skill: botField.list("skill", SKILLS),
	// The game takes the first Template, and the last of every other key.
	template: (bot, node) =>
		bot.template === "" && botField.text("template")(bot, node),
	weaponrestrictions: botField.list("weaponRestrictions", WEAPON_RESTRICTIONS),
};

const TANK_READERS: Record<string, Reader<Tank>> = {
	health: tankField.text("health"),
	name: tankField.text("name"),
	skin: tankField.text("skin"),
	speed: tankField.text("speed"),
	startingpathtracknode: tankField.text("startNode"),
};

const RAW_SPAWNERS = new Set(["squad", "randomchoice", "mob", "sentrygun"]);

/** The spawner a node is, or null when it is not one. */
export function readSpawner(node: KvNode): Spawner | null {
	const nodes = children(node);
	const key = node.key.toLowerCase();
	if (nodes && key === "tfbot") {
		const bot: Bot = {
			...newBot(),
			botClass: "",
			skill: "",
			...notesOf(node),
		};
		return readInto(bot, nodes, BOT_READERS);
	}
	if (nodes && key === "tank") {
		const tank: Tank = {
			...newTank(),
			extra: [],
			health: "",
			name: "",
			speed: "",
			startNode: "",
			...notesOf(node),
		};
		return readInto(tank, nodes, TANK_READERS);
	}
	return nodes && RAW_SPAWNERS.has(key)
		? { id: newId(), kind: "raw", node }
		: null;
}
