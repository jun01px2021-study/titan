// Every item and character attribute a robot can be given (#1618, #919): the
// 843 of the game's item schema and the 389 Rafmod adds. One line per
// attribute in the JSON files, `kind | group | means | says | words | for`:
// the control it is set with, its icon family, what it does, the value in
// words, extra search words, and the classes and weapons it works on.
// The lists are large: load this module lazily on a page.

import rafmod from "./attributes.rafmod.json";
import rest from "./attributes.tf2-rest.json";
import weapons from "./attributes.tf2-weapons.json";
import { listOf, parts } from "./line";

export type AttributeKind =
	| "color"
	| "cond"
	| "item"
	| "number"
	| "particle"
	| "share"
	| "switch"
	| "text"
	| "times";

export interface AttributeInfo {
	/** Classes and weapons it works on; empty is all of them. */
	for: readonly string[];
	/** The icon and colour family: damage, fire, blast, heal… */
	group: string;
	kind: AttributeKind;
	max?: number;
	means: string;
	min?: number;
	name: string;
	/** Whether only a server with Rafmod reads it. */
	rafmod: boolean;
	/** The result in words: `%` is the change, `#` the value. */
	says: string;
	words: string;
}

function read(name: string, line: string, isRafmod: boolean): AttributeInfo {
	const [kind = "", group = "", means = "", says = "", words = "", on = ""] =
		parts(line);
	const [base = "number", limits] = kind.split(":");
	const [min, max] = limits?.split("..").map(Number) ?? [];
	return {
		for: listOf(on),
		group,
		kind: base as AttributeKind,
		max,
		means,
		min,
		name,
		rafmod: isRafmod,
		says,
		words,
	};
}

export const ATTRIBUTES: readonly AttributeInfo[] = [
	...Object.entries({ ...weapons, ...rest }).map(([name, line]) =>
		read(name, line, false)
	),
	...Object.entries(rafmod).map(([name, line]) => read(name, line, true)),
];

const BY_NAME = new Map(
	ATTRIBUTES.map((info) => [info.name.toLowerCase(), info])
);

/** The attribute of this name, however it is capitalised. */
export const attributeInfo = (name: string): AttributeInfo | null =>
	BY_NAME.get(name.trim().toLowerCase()) ?? null;

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`.replace("-", "−"));
const rounded = (n: number) => Math.round(n * 100) / 100;

/** What a value of the attribute does, in words: "+50% damage". */
export function attributeSays(info: AttributeInfo, value: string): string {
	const n = Number(value);
	if (!info.says || value.trim() === "" || Number.isNaN(n)) {
		return "";
	}
	if (info.kind === "times") {
		return n === 1
			? "No change"
			: info.says.replace("%", `${signed(rounded((n - 1) * 100))}%`);
	}
	if (info.kind === "share") {
		return info.says.replace("%", `${rounded(n * 100)}%`);
	}
	return info.says.includes("+#")
		? info.says.replace("+#", signed(rounded(n)))
		: info.says.replace("#", `${rounded(n)}`);
}

const RECORD_NAME = /^(?:CARD|SET BONUS|SPELL|halloween )|HIDDEN|DISPLAY ONLY/i;

/** What the search picker boosts an attribute by for the robot at hand. */
export interface AttributeUse {
	/** The robot's class, "soldier", and the weapons it carries, "rocket". */
	on: readonly string[];
	recent: readonly string[];
	/** The one weapon that is changed, when it is one: "rocket". */
	weapon?: readonly string[];
}

/**
 * How well an attribute suits what is being edited: up first are the ones for
 * the weapon at hand, then for the robot's class, then recent ones; twins of
 * another attribute and item records (trading, crafting) go last.
 */
export function attributeFit(info: AttributeInfo, use: AttributeUse): number {
	let fit = 0;
	if (info.group === "item" || RECORD_NAME.test(info.name)) {
		fit -= 0.6;
	}
	if (info.for.length > 0) {
		fit += info.for.some((name) => use.on.includes(name)) ? 0.35 : -0.15;
	}
	if (info.for.some((name) => use.weapon?.includes(name))) {
		fit += 0.2;
	}
	if (use.recent.includes(info.name)) {
		fit += 0.25;
	}
	return fit;
}
