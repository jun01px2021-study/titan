// The same stats for lists that name an attribute instead of numbering it: a
// balance list, a .pop file (#1818). TF2 has words and a colour for the ones
// it shows. The hidden ones have only the direction that helps the weapon's
// owner, from the game's effect_type: "up" is good above normal, "down" below
// it, "good" and "bad" are things that are on or off.
import type { ItemStat } from "../item-details";
import hidden from "./hidden-attributes.json";
import { tf2Stat, tf2StatShape } from "./item-stats";
import ids from "./tf2-attribute-ids.json";

type Tone = ItemStat["tone"];

const IDS: Readonly<Record<string, number>> = ids;
const HIDDEN: Readonly<Record<string, string>> = hidden;

const keyOf = (name: string) => name.trim().toLowerCase();

/** How TF2 words this value; null where it shows nothing. */
export function namedStat(name: string, value: string): ItemStat | null {
	const id = IDS[keyOf(name)];
	return id === undefined || value.trim() === ""
		? null
		: tf2Stat(id, Number(value));
}

/** "+X% damage bonus", for an attribute nobody has given a value yet. */
export function namedStatShape(name: string): ItemStat | null {
	const id = IDS[keyOf(name)];
	return id === undefined ? null : tf2StatShape(id);
}

/** Good or bad of an attribute TF2 hides; `normal` is the value that does nothing. */
export function hiddenTone(name: string, value: number, normal: number): Tone {
	const way = HIDDEN[keyOf(name)];
	if (!way || Number.isNaN(value) || value === normal) {
		return "plain";
	}
	if (way === "good" || way === "bad") {
		return way;
	}
	return (way === "up") === value > normal ? "good" : "bad";
}
