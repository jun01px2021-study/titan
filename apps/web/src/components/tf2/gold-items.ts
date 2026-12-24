// The Australium weapons of the TF2 builder and the loadout page: each stands in
// the backpack as an item of its own, with its gold picture and TF2's name for
// it. A pick keeps the weapon's own number and says `australium`.

import {
	ALWAYS_GOLD,
	type GoldWeapon,
	goldWeapon,
} from "@hype/contracts/tf2-items/gold";
import { sameWeapon } from "@hype/contracts/tf2-items/look";
import {
	type CatalogEntry,
	type ClassCatalog,
	catalogItem,
	type ItemPick,
} from "@hype/tf-stage";

const THE = /^The /;

/** The gold version a pick asks for; undefined for one TF2 never made. */
export const goldOf = ({
	australium,
	defindex,
}: ItemPick): GoldWeapon | undefined =>
	australium ? goldWeapon(defindex) : undefined;

/** A weapon's entry as its Australium: "Australium Black Box", in gold. */
export function goldEntry(
	defindex: number,
	entry: CatalogEntry
): CatalogEntry | undefined {
	const gold = goldWeapon(defindex);
	return (
		gold && {
			...entry,
			i: gold.picture,
			n: `Australium ${entry.n.replace(THE, "")}`,
		}
	);
}

/** The entry of a picked item, under the name and picture it is worn in. */
export function kitEntry(
	catalog: ClassCatalog,
	item: ItemPick
): CatalogEntry | undefined {
	const entry = catalogItem(catalog, item.defindex);
	return (entry && item.australium && goldEntry(item.defindex, entry)) || entry;
}

/** Whether two picks are the same item of the backpack: a weapon and its
 * Australium are two. */
export function sameItem(a: ItemPick, b: ItemPick): boolean {
	const gold = goldOf(a);
	return gold || goldOf(b)
		? gold?.defindex === goldOf(b)?.defindex
		: a.defindex === b.defindex;
}

/** Whether two picks are one weapon, gold or not. */
export const sameGun = (a: ItemPick, b: ItemPick): boolean =>
	sameWeapon(a.defindex).includes(b.defindex);

/** What a search finds an item by next to its name: gold ones by "gold", and
 * the three that are always gold by "Australium" too. */
export function goldWords({ australium, defindex }: ItemPick): string {
	if (ALWAYS_GOLD.includes(defindex)) {
		return " australium gold";
	}
	return australium ? " gold" : "";
}
