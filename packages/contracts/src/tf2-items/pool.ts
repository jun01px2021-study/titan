// What a slot of a TF2 loadout can take, from the item data of a class: the
// list of the item picker, and what a random slot set to "everything" picks
// from (#2285). The site and the server read it here, so a random slot never
// gives what the picker does not show.

/** What the rule reads of an item (items-<class>.json). */
export interface PoolEntry {
	/** Backpack picture. */
	i?: string;
	/** Model. */
	m?: string;
	n: string;
	/** Newer than the converted models. */
	nm?: number;
	/** Where a cosmetic sits on the body. */
	r?: readonly string[];
	s: string;
}

/** What the item data calls a watch and is not one: a crafting token. */
const TOKEN = /^Slot Token/;
const MEDAL = "medal";

/** Whether a slot offers an item: a hat or weapon that has a picture and a
 * model, a newer one whose model is not made yet, a watch with a picture and
 * every taunt. */
function offered({ i, m, n, nm, s }: PoolEntry): boolean {
	if (s === "pda2") {
		return Boolean(i) && !TOKEN.test(n);
	}
	return Boolean(s === "taunt" || nm || (m && i));
}

/** A tournament medal. There are thousands: the picker shows them only when
 * asked for, and "everything" leaves them out. */
export const isMedal = ({ r }: Pick<PoolEntry, "r">): boolean =>
	r?.includes(MEDAL) ?? false;

/**
 * The numbers of the items a slot offers, oldest first. TF2 lists many items
 * several times over (stock and its upgradeable twin, one medal per season),
 * so of those with the same name and model only the first is in the list.
 */
export function poolNumbers(
	items: Readonly<Record<string, PoolEntry>>,
	slot: string
): number[] {
	const seen = new Set<string>();
	const pool: number[] = [];
	const numbered = Object.entries(items)
		.map(([key, entry]) => ({ defindex: Number(key), entry }))
		.toSorted((a, b) => a.defindex - b.defindex);
	for (const { defindex, entry } of numbered) {
		const twin = `${entry.n}|${entry.m ?? ""}`;
		if (entry.s === slot && offered(entry) && !seen.has(twin)) {
			seen.add(twin);
			pool.push(defindex);
		}
	}
	return pool;
}
