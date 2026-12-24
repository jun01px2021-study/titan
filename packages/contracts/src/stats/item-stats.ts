// Stats of a TF2 weapon in the game's own words (#1651, #1818). The wording
// and which stats are good or bad come from TF2's item schema, kept in
// ./tf2-attributes.json as "kind | tone | expect | flip | text" by attribute
// index:
//   kind    how the stored value becomes the number shown
//   tone    good (blue), bad (red) or plain
//   expect  the sign the text is written for: up, down or any
//   flip    the attribute that words the opposite sign, or -
// TF2 has two attributes for most stats ("+20% damage bonus" and "20% damage
// penalty"), and a weapon can carry either with any value, so a value that
// goes the other way is worded by its opposite. An attribute that is not in
// the file is one TF2 does not show either.
import type { ItemStat } from "../item-details";
import table from "./tf2-attributes.json";

type Kind =
	| "add"
	| "inverse"
	| "on"
	| "percent"
	| "share"
	| "sheen"
	| "streaker"
	/** A multiplier TF2 has a sentence for: 1 is the normal game. */
	| "unless1";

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

/** Kinds that are a sentence without a number, and the value that means "off". */
const OFF: Partial<Record<Kind, number>> = { on: 0, unless1: 1 };

const OPPOSITE = { bad: "good", good: "bad", plain: "plain" } as const;
const ORDER = { bad: 1, good: 0, plain: 2 } as const;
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
export function tf2Stat(id: number, value: number): ItemStat | null {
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
	const off = OFF[own.kind];
	if (off !== undefined) {
		return value === off ? null : { text: own.text, tone: own.tone };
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
export function tf2StatRange(
	id: number,
	worst: number,
	best: number
): StatRange | null {
	const to = tf2Stat(id, best);
	if (!to) {
		return null;
	}
	const from = tf2Stat(id, worst);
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

/** The words of an attribute before it has a value: "+X% damage bonus". */
export function tf2StatShape(id: number): ItemStat | null {
	const row = ROWS.get(id);
	return row ? { text: row.text.replace("%s1", "X"), tone: row.tone } : null;
}

/** Each line once, as TF2 lists them: good, then bad, then neutral. */
export function sortedStats(stats: Iterable<ItemStat>): ItemStat[] {
	const lines = new Map<string, ItemStat>();
	for (const stat of stats) {
		lines.set(stat.text, stat);
	}
	return [...lines.values()].sort((a, b) => ORDER[a.tone] - ORDER[b.tone]);
}

/** One TF2 attribute: its definition index and value. */
export interface StatValue {
	id: number;
	value: number;
}

/** The stats of a weapon that TF2 shows. */
export const itemStats = (
	attrs: readonly StatValue[] | null | undefined
): ItemStat[] =>
	sortedStats(
		(attrs ?? []).flatMap(
			(attr) => tf2Stat(Number(attr.id), Number(attr.value)) ?? []
		)
	);
