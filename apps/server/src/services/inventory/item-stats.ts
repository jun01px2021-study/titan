// The stats of a weapon kept in MvM, in TF2's own words (#1651). The wording
// and which stats are good or bad come from TF2's item schema, kept in
// ./tf2-attributes.json as "kind | tone | expect | flip | text" by attribute
// index:
//   kind    how the stored value becomes the number shown
//   tone    good (blue), bad (red) or plain
//   expect  the sign the text is written for: up, down or any
//   flip    the attribute that words the opposite sign, or -
// TF2 has two attributes for most stats ("+20% damage bonus" and "20% damage
// penalty"), and a robot's weapon can carry either with any value, so a value
// that goes the other way is worded by its opposite. An attribute that is not
// in the file is one TF2 does not show either.
import type { ItemStat } from "@hype/contracts/item-details";

import table from "./tf2-attributes.json";
import baseStats from "./weapon-base-stats.json";

type Kind =
	| "add"
	| "inverse"
	| "on"
	| "percent"
	| "share"
	| "sheen"
	| "streaker";

interface StatRow {
	expect: string;
	flip: number | null;
	kind: Kind;
	text: string;
	tone: ItemStat["tone"];
}

const ROWS = new Map<number, StatRow>(
	Object.entries(table.attributes).map(([id, line]) => {
		const [kind, tone, expect, flip, ...text] = line.split(" | ");
		return [
			Number(id),
			{
				expect: expect ?? "any",
				flip: flip === "-" ? null : Number(flip),
				kind: kind as Kind,
				text: text.join(" | "),
				tone: tone as ItemStat["tone"],
			},
		];
	})
);

const NAMES: Partial<Record<Kind, Record<string, string>>> = {
	sheen: table.sheens,
	streaker: table.killstreakers,
};

const OPPOSITE = { bad: "good", good: "bad", plain: "plain" } as const;
const ORDER = { bad: 2, good: 0, plain: 1 } as const;
/** Words that say the direction themselves: "20% slower", never "-20% slower". */
const DIRECTION =
	/\b(?:slower|faster|less|more|longer|shorter|greater|reduced|reduces|reduction|increased|decreased|resistance|vulnerability)\b/i;

/** The number a value is shown as. */
function shownNumber(kind: Kind, value: number): number {
	if (kind === "add") {
		return Math.round(value * 100) / 100;
	}
	let n = value * 100;
	if (kind === "percent") {
		n = value * 100 - 100;
	} else if (kind === "inverse") {
		n = 100 - value * 100;
	}
	return Math.round(n) || Math.round(n * 10) / 10;
}

const digits = (n: number) => Math.abs(n).toLocaleString("en-US");

function withNumber(row: StatRow, n: number, against: boolean): string {
	const signed = `${n < 0 ? "-" : "+"}${digits(n)}`;
	if (row.text.includes("+%s1")) {
		return row.text.replace("+%s1", signed);
	}
	if (row.text.includes("-%s1") || DIRECTION.test(row.text)) {
		return row.text.replace("%s1", against ? `-${digits(n)}` : digits(n));
	}
	return row.text.replace("%s1", n < 0 || against ? signed : digits(n));
}

/** Whether a number goes the other way than the text is written for. */
const isAgainst = (row: StatRow, n: number) =>
	(row.expect === "up" && n < 0) || (row.expect === "down" && n > 0);

/** One attribute as TF2 describes it, or null for one TF2 does not show. */
export function statLine(id: number, value: number): ItemStat | null {
	const own = ROWS.get(id);
	if (!(own && Number.isFinite(value))) {
		return null;
	}
	const names = NAMES[own.kind];
	if (names) {
		const name = names[String(Math.round(value))];
		return name
			? { text: own.text.replace("%s1", name), tone: own.tone }
			: null;
	}
	if (own.kind === "on") {
		return value === 0 ? null : { text: own.text, tone: own.tone };
	}
	let row = own;
	let n = shownNumber(row.kind, value);
	const opposite = own.flip === null ? undefined : ROWS.get(own.flip);
	if (opposite && isAgainst(row, n)) {
		row = opposite;
		n = shownNumber(row.kind, value);
	}
	if (n === 0) {
		return null;
	}
	const against = isAgainst(row, n);
	return {
		text: withNumber(row, n, against),
		tone: against ? OPPOSITE[row.tone] : row.tone,
	};
}

const NUMBER = /[+-]?\d[\d,]*(?:\.\d+)?%?/;

/** A stat between two values, in TF2's words. */
export interface StatRange {
	/** "+5% to +20%"; null for a stat that is there or not. */
	numbers: string | null;
	/** "+5% to +20% damage bonus". */
	text: string;
	tone: ItemStat["tone"];
}

/** The range a stat is rolled in (#1838), or null for one TF2 does not show. */
export function statRange(
	id: number,
	worst: number,
	best: number
): StatRange | null {
	const to = statLine(id, best);
	if (!to) {
		return null;
	}
	const from = statLine(id, worst);
	const low = from?.text.match(NUMBER)?.[0];
	const high = to.text.match(NUMBER)?.[0];
	if (!(low && high) || low === high) {
		return { numbers: null, ...to };
	}
	const numbers = `${low} to ${high}`;
	return {
		numbers,
		text: to.text.replace(NUMBER, () => numbers),
		tone: to.tone,
	};
}

/** One TF2 attribute: its definition index and value. */
export interface StatValue {
	id: number;
	value: number;
}

/** The stats of a weapon: good ones first, then plain, then bad. */
export function itemStats(
	attrs: readonly StatValue[] | null | undefined
): ItemStat[] {
	const lines = new Map<string, ItemStat>();
	for (const attr of attrs ?? []) {
		const line = statLine(Number(attr.id), Number(attr.value));
		if (line) {
			lines.set(line.text, line);
		}
	}
	return [...lines.values()].sort((a, b) => ORDER[a.tone] - ORDER[b.tone]);
}

/** The stats the TF2 weapon with this item number has by itself. */
function baseStatsOf(defindex: number): StatValue[] {
	const line = (baseStats as Record<string, string>)[String(defindex)] ?? "";
	return line
		.split(" ")
		.filter((pair) => pair !== "")
		.map((pair) => {
			const [id, value] = pair.split("=");
			return { id: Number(id), value: Number(value) };
		});
}

/** The parts of a stored weapon its own stats are read from. */
interface StatsWeapon {
	attrs?: readonly StatValue[] | null;
	defindex?: number | null;
}

/**
 * Every attribute of a kept weapon. The copy is saved with only the stats that
 * were set on it, so the TF2 weapon's own ones are added; where both have the
 * same stat the copy's counts, as in the game.
 */
export function setStats(weapon: StatsWeapon): StatValue[] {
	const attrs = (weapon.attrs ?? []).map((attr) => ({
		id: Number(attr.id),
		value: Number(attr.value),
	}));
	const set = new Set(attrs.map((attr) => attr.id));
	const own = baseStatsOf(weapon.defindex ?? -1);
	return [...attrs, ...own.filter((attr) => !set.has(attr.id))];
}

/** Every stat of a kept weapon, in TF2's words. */
export const weaponStats = (weapon: StatsWeapon): ItemStat[] =>
	itemStats(setStats(weapon));
