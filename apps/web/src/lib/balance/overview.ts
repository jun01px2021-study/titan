// Every weapon of a balance list with its live stats, for the overview below
// the votes (#1785). Server only: the stat words need the whole attribute
// catalogue.
import { balanceWeapons } from "@hype/contracts/balance/changes";
import type { BalanceListId } from "@hype/contracts/balance/lists";
import type { BalanceLive } from "@hype/contracts/balance/suggestions";
import type { ItemStat } from "@hype/contracts/item-details";

import { statLines } from "./stat-words";
import classes from "./weapon-classes.json";

const FITS: Readonly<Record<string, readonly string[]>> = classes;

export interface OverviewWeapon {
	/** The classes and slots it is for: "engineer primary". */
	fits: readonly string[];
	id: string;
	name: string;
	/** The ids of its open votes. */
	open: string[];
	/** What the search looks at besides the name and the stats. */
	search: string;
	/** What it does now, in TF2's words. */
	stats: ItemStat[];
	/** Whether its live stats come from a vote. */
	voted: boolean;
}

/** The classes and slots a weapon is for. */
export const weaponFits = (id: string): readonly string[] => FITS[id] ?? [];

/** `open` and `voted` can be missing while an older server still answers. */
export function balanceOverview(
	list: BalanceListId,
	{
		changes,
		open = [],
		voted = [],
	}: Pick<BalanceLive, "changes"> & Partial<Pick<BalanceLive, "open" | "voted">>
): OverviewWeapon[] {
	const byVote = new Set(voted);
	return balanceWeapons(list, changes).map(
		({ attributes, id, keys, name }) => ({
			fits: weaponFits(id),
			id,
			name,
			open: open.filter(({ weapon }) => weapon === id).map((vote) => vote.id),
			search: [...keys, ...attributes.map((row) => row.name)].join(" "),
			stats: statLines(attributes),
			voted: byVote.has(id),
		})
	);
}
