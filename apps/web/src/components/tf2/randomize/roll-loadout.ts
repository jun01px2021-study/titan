// Random loadouts for the TF2 builder (#1660). Everything it deals can be
// worn in TF2 as it stands: weapons the class has in their own slot,
// cosmetics that don't sit on the same part of the body, paint only on what
// takes paint and an Unusual effect only on a hat. No React here.

import type { OwnedItem } from "@hype/contracts/tf2-trading";
import {
	type CatalogEntry,
	type ClassCatalog,
	catalogItem,
	HELD_ORDER,
	type TfClass,
	UNUSUAL_BY_TF_ID,
} from "@hype/tf-stage";

import type { Dice } from "@/lib/randomize/dice";

import {
	COSMETIC_SLOTS,
	isWeaponSlot,
	type Kit,
	type KitItem,
	poolFor,
	SLOT_IDS,
	type SlotId,
	type WeaponSlot,
} from "../loadout-kit";
import { canColor, PAINTS } from "../paints";

export const LOADOUT_PARTS = [
	{ id: "class", name: "Class" },
	{ id: "weapons", name: "Weapons" },
	{ id: "cosmetics", name: "Cosmetics" },
	{ id: "paint", name: "Paint" },
	{ id: "unusual", name: "Unusual effect" },
] as const;

export type LoadoutPart = (typeof LOADOUT_PARTS)[number]["id"];

export const COLOURS = [
	{ id: "any", name: "Any" },
	{ id: "team", name: "Team" },
	{ id: "gold", name: "Gold" },
	{ id: "green", name: "Green" },
	{ id: "pink", name: "Pink" },
	{ id: "dark", name: "Dark" },
	{ id: "light", name: "Light" },
] as const;

export type ColourId = (typeof COLOURS)[number]["id"];

export const THEMES = [
	{ id: "any", name: "Any" },
	{ id: "halloween", name: "Halloween" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

const every = PAINTS.map(({ color }) => color);

/** The cans of each colour, by the colour a pick keeps. */
export const CANS: Readonly<Record<ColourId, readonly number[]>> = {
	any: every,
	dark: [0x14_14_14, 0x2f_4f_4f, 0x2d_2d_24, 0x51_38_4a, 0x48_38_38],
	gold: [0xe7_b5_3b, 0xcf_73_36, 0xc3_6c_2d, 0xa5_75_45],
	green: [0xbc_dd_b3, 0x32_cd_32, 0x72_9e_42, 0x80_80_00, 0x42_4f_3b],
	light: [0xe6_e6_e6, 0xc5_af_91, 0xf0_e6_8c, 0xa8_9a_8c],
	pink: [0xff_69_b4, 0xd8_be_d8, 0x7d_40_71, 0xe9_96_7a],
	team: PAINTS.flatMap(({ blu, color }) => (blu === undefined ? [] : color)),
};

/** The effects the 3D merc shows, by TF2's id. */
export const DRAWN_EFFECTS: readonly number[] =
	Object.keys(UNUSUAL_BY_TF_ID).map(Number);

const HATS: ReadonlySet<string> = new Set(["hat", "whole_head"]);
const PAINTED_SHARE = 0.75;
const UNUSUAL_SHARE = 0.75;
/** A class's own cosmetics come up more often than those all nine share. */
const OWN_WEIGHT = 3;

/** An item in a slot, with the entry that says where it sits. */
interface Piece {
	entry: CatalogEntry;
	item: KitItem;
}

export interface LoadoutRoll {
	/** The class's own catalog: the new class's, when that was rolled. */
	catalog: ClassCatalog;
	colour: ColourId;
	dice: Dice;
	/** What he wears now, in this class or the one before it. */
	kit: Kit;
	/** The items to deal from, with their own paint and effects; null deals
	 * from every item in TF2. */
	owned: readonly OwnedItem[] | null;
	parts: ReadonlySet<LoadoutPart>;
	theme: ThemeId;
}

/** Another class than the one shown; one the player owns something for when
 * only their own items are dealt. */
export function rollClass(
	dice: Dice,
	now: TfClass,
	classes: readonly TfClass[],
	owned: readonly OwnedItem[] | null
): TfClass {
	const others = classes.filter((cls) => cls !== now);
	const dressed = others.filter((cls) =>
		owned?.some((item) => item.classes.includes(cls))
	);
	return dice.pick(dressed.length > 0 ? dressed : others);
}

/** What of a kit another class can put on, each in the same slot. */
export function fitKit(catalog: ClassCatalog, kit: Kit): Kit {
	const fits: Kit = {};
	for (const slot of SLOT_IDS) {
		const item = kit[slot];
		const entry = item && catalogItem(catalog, item.defindex);
		const wanted = slot.startsWith("cosmetic") ? "cosmetic" : slot;
		if (item && entry?.s === wanted) {
			fits[slot] = item;
		}
	}
	return fits;
}

/** Whether two cosmetics would sit on the same part of the body. One that
 * doesn't say where it sits could be anywhere. */
function clash(a: CatalogEntry, b: CatalogEntry): boolean {
	const taken = a.r ?? [];
	const wanted = b.r ?? [];
	return (
		taken.length === 0 ||
		wanted.length === 0 ||
		wanted.some((region) => taken.includes(region))
	);
}

const isHat = ({ r }: CatalogEntry): boolean =>
	r?.[0] !== undefined && HATS.has(r[0]);

const isMedal = ({ r }: CatalogEntry): boolean => r?.includes("medal") ?? false;

/** A copy the player owns, as a pick with its own paint, skin and effect. */
function ownPick({ spec }: OwnedItem): KitItem {
	return {
		defindex: spec.defindex,
		...(spec.killstreak ? { killstreak: spec.killstreak } : {}),
		...(spec.paint === undefined ? {} : { paint: canColor(spec.paint) }),
		...(spec.skin === undefined ? {} : { skin: spec.skin }),
		...(spec.effect === undefined ? {} : { unusual: spec.effect }),
		...(spec.wear === undefined ? {} : { wear: spec.wear }),
	};
}

/** What can go in a slot and shows on the merc: everything TF2 has, or the
 * player's own. */
function piecesFor(
	{ catalog, owned }: LoadoutRoll,
	slot: SlotId
): readonly Piece[] {
	if (!owned) {
		return poolFor(catalog, slot).flatMap(({ defindex, entry }) =>
			entry.nm ? [] : { entry, item: { defindex } }
		);
	}
	const wanted = isWeaponSlot(slot) ? slot : "cosmetic";
	return owned.flatMap((copy) => {
		const entry = catalogItem(catalog, copy.spec.defindex);
		return entry?.m && !entry.nm && entry.s === wanted
			? { entry, item: ownPick(copy) }
			: [];
	});
}

/** A weapon for the slot, another than the one there if there is one. */
function rollWeapon(roll: LoadoutRoll, slot: WeaponSlot): KitItem | undefined {
	const stock = roll.catalog.stock[slot];
	const now = roll.kit[slot]?.defindex ?? stock;
	const all = piecesFor(roll, slot).map(({ item }) => item);
	if (stock !== undefined && !all.some(({ defindex }) => defindex === stock)) {
		all.push({ defindex: stock });
	}
	const others = all.filter(({ defindex }) => defindex !== now);
	const from = others.length > 0 ? others : all;
	return from.length > 0 ? roll.dice.pick(from) : undefined;
}

/** A hat, then up to two cosmetics that go with it. */
function rollCosmetics(roll: LoadoutRoll): readonly KitItem[] {
	const { dice, theme } = roll;
	const pool = piecesFor(roll, "cosmetic1").filter(
		({ entry }) =>
			!isMedal(entry) &&
			(theme === "halloween" ? entry.h?.startsWith("halloween") : !entry.h)
	);
	const worn: Piece[] = [];
	for (const slot of COSMETIC_SLOTS) {
		const room = pool.filter(({ entry }) =>
			worn.every((other) => !clash(other.entry, entry))
		);
		const hats = room.filter(({ entry }) => isHat(entry));
		const from = slot === "cosmetic1" && hats.length > 0 ? hats : room;
		if (from.length > 0) {
			worn.push(
				dice.weighted(from, ({ entry }) =>
					entry.m?.includes("all_class") ? 1 : OWN_WEIGHT
				)
			);
		}
	}
	return worn.map(({ item }) => item);
}

function without<K extends "paint" | "unusual">(item: KitItem, key: K) {
	const { [key]: _gone, ...rest } = item;
	return rest;
}

/** The kit with every cosmetic changed by `change`. */
function eachCosmetic(
	{ catalog }: LoadoutRoll,
	kit: Kit,
	change: (item: KitItem, entry: CatalogEntry | undefined) => KitItem
): Kit {
	const next = { ...kit };
	for (const slot of COSMETIC_SLOTS) {
		const item = next[slot];
		if (item) {
			next[slot] = change(item, catalogItem(catalog, item.defindex));
		}
	}
	return next;
}

const wornNow = (kit: Kit, key: "paint" | "unusual"): number | undefined =>
	COSMETIC_SLOTS.map((slot) => kit[slot]?.[key]).find(
		(value) => value !== undefined
	);

/** One of the list, another than `now` if there is one. */
function another(dice: Dice, list: readonly number[], now?: number): number {
	const others = list.filter((value) => value !== now);
	return dice.pick(others.length > 0 ? others : list);
}

/** One colour for everything that takes paint. */
function paintKit(roll: LoadoutRoll, kit: Kit): Kit {
	const { colour, dice, parts } = roll;
	const now = wornNow(roll.kit, "paint");
	let color = now;
	if (parts.has("paint")) {
		// A roll of everything leaves some mercs unpainted, unless a colour was
		// asked for.
		const bare =
			parts.size > 1 && colour === "any" && !dice.chance(PAINTED_SHARE);
		color = bare ? undefined : another(dice, CANS[colour], now);
	}
	return eachCosmetic(roll, kit, (item, entry) =>
		color !== undefined && entry?.p
			? { ...item, paint: color }
			: without(item, "paint")
	);
}

/** At most one Unusual, and only a hat. */
function crownKit(roll: LoadoutRoll, kit: Kit): Kit {
	const { catalog, dice, parts } = roll;
	const now = wornNow(roll.kit, "unusual");
	let effect = now;
	if (parts.has("unusual")) {
		const plain = parts.size > 1 && !dice.chance(UNUSUAL_SHARE);
		effect = plain ? undefined : another(dice, DRAWN_EFFECTS, now);
	}
	const bare = eachCosmetic(roll, kit, (item) => without(item, "unusual"));
	const slot = hatSlot(catalog, bare);
	const hat = slot && bare[slot];
	return hat && effect !== undefined
		? { ...bare, [slot]: { ...hat, unusual: effect } }
		: bare;
}

/** The slot of the hat he wears, if he wears one. */
export function hatSlot(catalog: ClassCatalog, kit: Kit) {
	return COSMETIC_SLOTS.find((slot) => {
		const item = kit[slot];
		const entry = item && catalogItem(catalog, item.defindex);
		return entry ? isHat(entry) : false;
	});
}

/** Whether he wears anything that takes paint. */
export function takesPaint(catalog: ClassCatalog, kit: Kit): boolean {
	return COSMETIC_SLOTS.some((slot) => {
		const item = kit[slot];
		return item ? catalogItem(catalog, item.defindex)?.p === 1 : false;
	});
}

/** The kit with the rolled parts dealt anew and the others as they were:
 * new cosmetics take over the paint and effect of the old ones. The player's
 * own items come as they are, with their own paint and effect. */
export function rollKit(roll: LoadoutRoll): Kit {
	const { owned, parts } = roll;
	let kit = parts.has("class")
		? fitKit(roll.catalog, roll.kit)
		: { ...roll.kit };
	if (parts.has("weapons")) {
		for (const slot of HELD_ORDER) {
			const weapon = rollWeapon(roll, slot);
			if (weapon) {
				kit[slot] = weapon;
			}
		}
	}
	const dressed = parts.has("cosmetics");
	if (dressed) {
		const worn = rollCosmetics(roll);
		for (const [at, slot] of COSMETIC_SLOTS.entries()) {
			const item = worn[at];
			if (item) {
				kit[slot] = item;
			} else {
				delete kit[slot];
			}
		}
	}
	if (owned) {
		return kit;
	}
	if (dressed || parts.has("paint")) {
		kit = paintKit(roll, kit);
	}
	return dressed || parts.has("unusual") ? crownKit(roll, kit) : kit;
}
