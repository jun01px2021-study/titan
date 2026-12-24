// The stats of a weapon kept in MvM (#1651): the copy's own and those of the
// TF2 weapon it is, in the words of @hype/contracts/stats/item-stats.
import type { ItemStat } from "@hype/contracts/item-details";
import { itemStats, type StatValue } from "@hype/contracts/stats/item-stats";

import baseStats from "./weapon-base-stats.json";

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
