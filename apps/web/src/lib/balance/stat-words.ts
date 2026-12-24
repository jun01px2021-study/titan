// What the stats of a balance list's weapon do, in the words TF2 uses
// (#1785): "+50% damage", not "damage bonus 1.5". The words are those of the
// attribute catalogue; this adds what the lists need on top of it.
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
import {
	type AttributeInfo,
	attributeInfo,
	attributeSays,
} from "@hype/contracts/mvm/catalog/attributes";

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

/**
 * What one stat does: "+50% damage", "You cannot be set on fire". Of a
 * subtitle: its text in one row.
 */
export function statWords({ name, value }: BalanceAttribute): string {
	if (name === BAN.name) {
		return "Banned";
	}
	if (name === LINE_TEXT) {
		return value.replaceAll(SPACES, " ");
	}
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

export interface StatChange {
	/** null: the weapon does not have it any more. */
	after: string | null;
	/** null: the weapon did not have it. */
	before: string | null;
	/** What the stat is about: "Shoots faster". */
	label: string;
	name: string;
}

/** One value beside its label: "On", or what it does. */
function besideLabel(attribute: BalanceAttribute): string {
	const info = attributeInfo(attribute.name);
	if (!info) {
		return attribute.value;
	}
	return isSwitch(info) && !VALUES[info.name.toLowerCase()]
		? onOff(attribute.value)
		: statWords(attribute);
}

const onOff = (value: string) => (Number(value) === 0 ? "Off" : "On");

/** Old and new of a stat in words, with the game's numbers when the words of both are the same. */
export function statChange(diff: AttributeDiff): StatChange {
	const { after, before, name } = diff;
	const words = (value: string | null) =>
		value === null ? null : besideLabel({ name, value });
	const was = words(before);
	const next = words(after);
	const isAlike = was !== null && was === next && isChanged(diff);
	return {
		after: isAlike ? `${next} (${after})` : next,
		before: isAlike ? `${was} (${before})` : was,
		label: attributeInfo(name)?.means ?? name,
		name,
	};
}

/** The change in one line: "Shoots faster: −60% time between shots to −50% …". */
export function changeLine(diff: AttributeDiff): string {
	if (diff.name === BAN.name || diff.name === LINE_TEXT) {
		return diffText(diff);
	}
	const { after, before, label } = statChange(diff);
	if (after === null) {
		return `${label}: removed`;
	}
	return before === null
		? `${label}: ${after}`
		: `${label}: ${before} to ${after}`;
}
