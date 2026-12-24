// What the stats of a weapon do, in TF2's words and with its good and bad
// (#1785, #1818): "+50% damage bonus" in blue, not "damage bonus 1.5". For the
// balance lists and the Mission Maker. What TF2 hides has the words of the
// attribute catalogue; this adds what the lists need on top of both.
// The catalogue is large: a page's client part loads this lazily.
import {
	type AttributeDiff,
	diffText,
	isChanged,
} from "@hype/contracts/balance/changes";
import {
	BAN,
	type BalanceAttribute,
	LINE_TEXT,
} from "@hype/contracts/balance/lists";
import type { ItemStat } from "@hype/contracts/item-details";
import {
	type AttributeInfo,
	attributeInfo,
	attributeSays,
} from "@hype/contracts/mvm/catalog/attributes";
import { sortedStats } from "@hype/contracts/stats/item-stats";
import { hiddenTone, namedStat } from "@hype/contracts/stats/named-stats";

/** Its number picks a mode of the game: what it does says more than "2". */
const MODE =
	/^(?:Counter type|Crits unless target|Fires projectile type|Medigun charge type|Sound effect number|Weapon mode) /;
const MINUS = /-(?=\d)/g;
const SPACES = /\s+/g;

/** Values that mean something else than their attribute says. */
const VALUES: Readonly<Record<string, Readonly<Record<number, string>>>> = {
	"crit does no damage": { 0: "Critical hits deal damage" },
	"drop health pack on kill": { 0: "Kills leave no small medkit behind" },
	"jarate duration": { 0: "No Jarate on hit" },
	"kill eater score type": { 0: "Strange: it counts your kills" },
	mod_disguise_consumes_cloak: { 0: "Disguising uses no cloak" },
	"override projectile type": {
		1: "Fires bullets",
		2: "Fires rockets",
		23: "Fires healing bolts",
	},
	"provide on active": { 0: "Bonuses also count while it is not held" },
	"tickle enemies wielding same weapon": {
		0: "Does not make enemies laugh",
	},
};

/** It does something or it does not; its number says no more. */
const isSwitch = ({ kind, says }: AttributeInfo) =>
	kind === "switch" || says === "" || MODE.test(says);

/** The value inside what the words can say: a time never goes below none. */
function inRange({ kind, says }: AttributeInfo, value: string): string {
	const n = Number(value);
	if (kind === "times") {
		return String(Math.max(n, 0));
	}
	return kind === "share" && says.includes("chance")
		? String(Math.min(n, 1))
		: value;
}

/** A stat in the catalogue's words: "+50% damage", "You cannot be set on fire". */
function catalogWords({ name, value }: BalanceAttribute): string {
	const info = attributeInfo(name);
	if (!info) {
		return `${name}: ${value}`;
	}
	const n = Number(value);
	const own = VALUES[info.name.toLowerCase()]?.[n];
	if (own) {
		return own;
	}
	if (isSwitch(info)) {
		return n === 0 ? `Off: ${info.means}` : info.means;
	}
	if (info.kind === "times" && n === 1) {
		return info.says.startsWith("% ")
			? `Normal ${info.says.slice(2)}`
			: `Normal: ${info.means}`;
	}
	return attributeSays(info, inRange(info, value)).replace(MINUS, "−");
}

/** Numbers that only pick a step or a mode, so TF2's sentence says enough. */
const PICKS = /\b(?:level|levels|tier|condition)\b/;
const DIGIT = /\d/;

/** Whether the catalogue counts what TF2 only names: "10 extra air jumps". */
function saysMore(info: AttributeInfo, text: string): boolean {
	return (
		info.kind === "number" &&
		info.says.includes("#") &&
		!(isSwitch(info) || PICKS.test(info.says) || DIGIT.test(text))
	);
}

/** The value of an attribute that leaves the game as it is. */
const normalOf = (info: AttributeInfo | null) =>
	info?.kind === "times" ? 1 : 0;

/**
 * One stat as TF2 writes it, and whether it is good. A ban is "Banned", a
 * subtitle its text in one row; both are neutral.
 */
export function statLine(attribute: BalanceAttribute): ItemStat {
	const { name, value } = attribute;
	if (name === BAN.name) {
		return { text: "Banned", tone: "plain" };
	}
	if (name === LINE_TEXT) {
		return { text: value.replaceAll(SPACES, " "), tone: "plain" };
	}
	const info = attributeInfo(name);
	const shown = namedStat(name, value);
	if (shown && !(info && saysMore(info, shown.text))) {
		return shown;
	}
	return {
		text: catalogWords(attribute),
		tone: shown?.tone ?? hiddenTone(name, Number(value), normalOf(info)),
	};
}

/** Its words alone, for a search or a sentence. */
export const statWords = (attribute: BalanceAttribute): string =>
	statLine(attribute).text;

/** Every stat of a weapon once: good, then bad, then neutral. */
export const statLines = (attributes: readonly BalanceAttribute[]) =>
	sortedStats(attributes.map(statLine));

export interface StatChange {
	/** null: the weapon does not have it any more. */
	after: ItemStat | null;
	/** null: the weapon did not have it. */
	before: ItemStat | null;
	/** What the stat is about: "Shoots faster". */
	label: string;
	name: string;
}

/** One value beside its label: "On", or what it does. */
function besideLabel(attribute: BalanceAttribute): ItemStat {
	const info = attributeInfo(attribute.name);
	const line = statLine(attribute);
	if (!info) {
		return { ...line, text: attribute.value };
	}
	return isSwitch(info) && !VALUES[info.name.toLowerCase()]
		? { ...line, text: onOff(attribute.value) }
		: line;
}

const onOff = (value: string) => (Number(value) === 0 ? "Off" : "On");

/** Old and new of a stat in words, with the game's numbers when the words of both are the same. */
export function statChange(diff: AttributeDiff): StatChange {
	const { after, before, name } = diff;
	const words = (value: string | null) =>
		value === null ? null : besideLabel({ name, value });
	const was = words(before);
	const next = words(after);
	const isAlike = was !== null && was.text === next?.text && isChanged(diff);
	const exact = (stat: ItemStat | null, value: string | null) =>
		stat && isAlike ? { ...stat, text: `${stat.text} (${value})` } : stat;
	return {
		after: exact(next, after),
		before: exact(was, before),
		label: attributeInfo(name)?.means ?? name,
		name,
	};
}

/** The change in one line: "Shoots faster: +60% faster firing speed to +50% …". */
export function changeLine(diff: AttributeDiff): string {
	if (diff.name === BAN.name || diff.name === LINE_TEXT) {
		return diffText(diff);
	}
	const { after, before, label } = statChange(diff);
	if (after === null) {
		return `${label}: removed`;
	}
	return before === null
		? `${label}: ${after.text}`
		: `${label}: ${before.text} to ${after.text}`;
}
