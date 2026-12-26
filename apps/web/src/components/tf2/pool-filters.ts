// The filters and the sort of the TF2 item picker (#1910): what each one
// keeps, what it can offer for the open slot and in which order the items
// stand. A choice is offered only where the item data can answer it, so none
// of them empties the list or changes nothing. No React here.

import { titanTauntOf } from "@hype/contracts/taunts";
import { ALWAYS_GOLD } from "@hype/contracts/tf2-items/gold";
import { isMedal } from "@hype/contracts/tf2-items/pool";
import type { CatalogEntry, ItemPick } from "@hype/tf-stage";

import type { slotKind } from "./loadout-kit";
import type { PoolItem } from "./loadout-pool";

/** Weapons, cosmetics and taunts each have a list of their own. */
export type KindOfSlot = ReturnType<typeof slotKind>;

/** The switches: each is on or off. */
const POOL_SWITCHES = [
	"favourites",
	"recent",
	"paint",
	"styles",
	"festive",
	"australium",
] as const;
export type PoolSwitch = (typeof POOL_SWITCHES)[number];

/** The menus: each is one of its values, or "" for all. */
export type PoolMenu = "classes" | "kind" | "origin" | "part";
export const POOL_MENUS: Readonly<Record<PoolMenu, readonly string[]>> = {
	classes: ["own", "some", "all"],
	kind: ["stock", "unlock", "reskin", "tf2", "titan"],
	origin: ["halloween", "smissmas", "summer", "crate", "holiday", "medal"],
	part: ["head", "face", "body", "arms", "back", "legs", "feet", "floating"],
};
export const POOL_MENU_IDS = Object.keys(POOL_MENUS) as PoolMenu[];

export type PoolFilters = Record<PoolMenu, string> &
	Record<PoolSwitch, boolean>;

export const NO_FILTERS: PoolFilters = {
	australium: false,
	classes: "",
	favourites: false,
	festive: false,
	kind: "",
	origin: "",
	paint: false,
	part: "",
	recent: false,
	styles: false,
};

/** What this browser remembers of its player's picks, by `itemKey`. */
export interface PickMarks {
	favourites: readonly string[];
	recent: readonly string[];
}

/** An item of the picker by name: a weapon and its Australium are two. */
export const itemKey = ({ australium, defindex }: ItemPick): string =>
	australium ? `${defindex}-gold` : String(defindex);

const EVERY_CLASS = 9;

/** The part of the body each equip region of TF2 is on, first match first;
 * any other region is on the body. */
const PARTS: readonly [RegExp, string][] = [
	[
		/^(hat|whole_head|head_skin|ears)$|_(head_replacement|hair|headband)$/,
		"head",
	],
	[/^(face|glasses|lenses|beard)$|_(cigar|pipe|eyepatch)$/, "face"],
	[/^(back|pyro_tail)$|_(backpack|wings|quiver|belt_back)$/, "back"],
	[
		/^(arms|arm_tattoos|sleeves)$|_(shoulder|left_arm|hands|gloves|bandages)$/,
		"arms",
	],
	[/^pants$|_(pants|legs)$/, "legs"],
	[/^feet$/, "feet"],
	[/^disconnected_floating_item$/, "floating"],
];
const MEDAL = "medal";

/** The part of the body an equip region is on. */
export const partOf = (region: string): string =>
	PARTS.find(([regions]) => regions.test(region))?.[1] ?? "body";

function classesOf({ c = EVERY_CLASS }: CatalogEntry): string {
	if (c === 1) {
		return "own";
	}
	return c < EVERY_CLASS ? "some" : "all";
}

function originsOf(item: PoolItem): string[] {
	const { d, e, h } = item.entry;
	return [
		...(e ? [e] : []),
		...(d ? ["crate"] : []),
		...(h ? ["holiday"] : []),
		...(isMedal(item.entry) ? [MEDAL] : []),
	];
}

/** The type of a weapon, and whose a taunt is; a cosmetic has none. */
function typesOf({ defindex, entry }: PoolItem): string[] {
	if (entry.s === "taunt") {
		return [titanTauntOf(defindex) ? "titan" : "tf2"];
	}
	return entry.s === "cosmetic" ? [] : [entry.k ?? "unlock"];
}

/** What an item is in a menu: one value, several, or none. */
const VALUES: Record<PoolMenu, (item: PoolItem) => readonly string[]> = {
	classes: ({ entry }) => [classesOf(entry)],
	kind: typesOf,
	origin: originsOf,
	part: ({ entry }) => [
		...new Set((entry.r ?? []).filter((r) => r !== MEDAL).map(partOf)),
	],
};

const isGold = ({ australium, defindex }: PoolItem): boolean =>
	Boolean(australium) || ALWAYS_GOLD.includes(defindex);

const has: Record<PoolSwitch, (item: PoolItem, marks: PickMarks) => boolean> = {
	australium: isGold,
	favourites: (item, { favourites }) => favourites.includes(itemKey(item)),
	festive: ({ entry }) => entry.f === 1,
	paint: ({ entry }) => entry.p === 1,
	recent: (item, { recent }) => recent.includes(itemKey(item)),
	styles: ({ entry }) => entry.y === 1,
};

/** Thousands of tournament medals would bury the hats: they show when asked
 * for, and among the player's own favourites and recent picks. */
const medalsShow = ({ favourites, origin, recent }: PoolFilters): boolean =>
	origin === MEDAL || favourites || recent;

/** Whether an item passes every filter, `but` for one. */
function passes(
	item: PoolItem,
	filters: PoolFilters,
	marks: PickMarks,
	but?: PoolMenu | PoolSwitch
): boolean {
	if (but !== "origin" && isMedal(item.entry) && !medalsShow(filters)) {
		return false;
	}
	return (
		POOL_MENU_IDS.every(
			(menu) =>
				menu === but ||
				!filters[menu] ||
				VALUES[menu](item).includes(filters[menu])
		) &&
		POOL_SWITCHES.every(
			(name) => name === but || !filters[name] || has[name](item, marks)
		)
	);
}

/** The filters without the ones no item of this list has, such as one left on
 * in another slot: they would only empty the list. */
export function usableFilters(
	pool: readonly PoolItem[],
	filters: PoolFilters,
	marks: PickMarks
): PoolFilters {
	const usable = { ...filters };
	for (const menu of POOL_MENU_IDS) {
		if (!pool.some((item) => VALUES[menu](item).includes(filters[menu]))) {
			usable[menu] = "";
		}
	}
	for (const name of POOL_SWITCHES) {
		usable[name] = filters[name] && pool.some((item) => has[name](item, marks));
	}
	return usable;
}

/** How many items the list has with no filter on: the medals count only while
 * they can show. */
export const poolSize = (
	pool: readonly PoolItem[],
	filters: PoolFilters
): number =>
	medalsShow(filters)
		? pool.length
		: pool.filter(({ entry }) => !isMedal(entry)).length;

export const filterPool = (
	pool: readonly PoolItem[],
	filters: PoolFilters,
	marks: PickMarks
): PoolItem[] => pool.filter((item) => passes(item, filters, marks));

/** How many medals a list leaves out only because they are medals. */
export const hiddenMedals = (
	pool: readonly PoolItem[],
	filters: PoolFilters,
	marks: PickMarks
): number =>
	medalsShow(filters) || filters.origin
		? 0
		: pool.filter(
				(item) => isMedal(item.entry) && passes(item, filters, marks, "origin")
			).length;

interface PoolOffer {
	menus: Record<PoolMenu, { count: number; value: string }[]>;
	switches: PoolSwitch[];
}

/**
 * What can be chosen now: every value and switch that leaves something, with
 * the other filters as they are, and that not every item of the slot has.
 * `pool` is all of the slot, `found` what the search leaves of it.
 */
export function offerOf(
	pool: readonly PoolItem[],
	found: readonly PoolItem[],
	filters: PoolFilters,
	marks: PickMarks
): PoolOffer {
	const plain = pool.filter(({ entry }) => !isMedal(entry));
	const tellsApart = (test: (item: PoolItem) => boolean) =>
		!plain.every(test) || plain.length === 0;
	const menus = Object.fromEntries(
		POOL_MENU_IDS.map((menu) => {
			const left = found.filter((item) => passes(item, filters, marks, menu));
			const counts = new Map<string, number>();
			for (const value of left.flatMap(VALUES[menu])) {
				counts.set(value, (counts.get(value) ?? 0) + 1);
			}
			return [
				menu,
				POOL_MENUS[menu].flatMap((value) => {
					const count = counts.get(value) ?? 0;
					const tells = tellsApart((item) =>
						VALUES[menu](item).includes(value)
					);
					return count > 0 && tells ? [{ count, value }] : [];
				}),
			];
		})
	) as PoolOffer["menus"];
	const switches = POOL_SWITCHES.filter(
		(name) =>
			filters[name] ||
			(tellsApart((item) => has[name](item, marks)) &&
				found.some(
					(item) =>
						has[name](item, marks) &&
						passes(item, { ...filters, [name]: true }, marks)
				))
	);
	return { menus, switches };
}

export const ITEM_ORDERS = ["newest", "oldest", "az", "za", "worn"] as const;
export type ItemOrder = (typeof ITEM_ORDERS)[number];

/** The slot's first order: weapons begin with stock, hats and taunts with
 * the newest. */
export const firstOrder = (kind: KindOfSlot): ItemOrder =>
	kind === "weapon" ? "oldest" : "newest";

const THE = /^The /;
const nameOf = ({ entry }: PoolItem): string => entry.n.replace(THE, "");
const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
/** An Australium has its weapon's number: it stands right after it. */
const goldLast = (a: PoolItem, b: PoolItem): number =>
	Number(a.australium ?? false) - Number(b.australium ?? false);

/** TF2 numbers its items in the order they came, so the number is the age. */
const ORDERS: Record<
	ItemOrder,
	(a: PoolItem, b: PoolItem, worn: ReadonlyMap<number, number>) => number
> = {
	az: (a, b) => byName.compare(nameOf(a), nameOf(b)),
	newest: (a, b) => b.defindex - a.defindex,
	oldest: (a, b) => a.defindex - b.defindex,
	worn: (a, b, worn) =>
		(worn.get(b.defindex) ?? 0) - (worn.get(a.defindex) ?? 0) ||
		b.defindex - a.defindex,
	za: (a, b) => byName.compare(nameOf(b), nameOf(a)),
};

/** The items in an order; `worn` is how many players wear each. */
export const sortPool = (
	items: readonly PoolItem[],
	order: ItemOrder,
	worn: ReadonlyMap<number, number>
): PoolItem[] =>
	items.toSorted((a, b) => ORDERS[order](a, b, worn) || goldLast(a, b));
