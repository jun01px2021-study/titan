// The slots of a TF2 loadout set to Random (#2285): the game puts another item
// in one at every spawn, from everything the class can wear there or from the
// player's own selection. The kit keeps what the slot had before, its normal
// item, for when there is nothing to pick. No React here.

import { titanTauntOf } from "@hype/contracts/taunts";
import type { RandomNow } from "@hype/contracts/tf2-creations/active";
import type { RandomSlot } from "@hype/contracts/tf2-creations/random";
import { isMedal } from "@hype/contracts/tf2-items/pool";
import {
	type CatalogEntry,
	type ClassCatalog,
	catalogItem,
} from "@hype/tf-stage";

import { sameItem } from "./gold-items";
import {
	COSMETIC_SLOTS,
	clash,
	isCosmeticSlot,
	type Kit,
	type KitItem,
	SLOT_IDS,
	type SlotId,
	savedSlot,
} from "./loadout-kit";
import { poolFor } from "./loadout-pool";
import { isTauntSlot, TAUNT_SLOTS, tauntPlace } from "./taunt-slots";

/** What a random slot picks from. The player's selection stays while the slot
 * picks from everything. */
export interface SlotRandom {
	from: RandomSlot["from"];
	items: readonly KitItem[];
}

export type RandomSlots = Partial<Record<SlotId, SlotRandom>>;

/** What a class has in its slots: the picked items, and which slots are
 * random. */
export interface Dressed {
	kit: Kit;
	random: RandomSlots;
}

/** The number of a random slot: the cosmetics and the taunts have one. */
export function randomPlace(slot: SlotId): Pick<RandomSlot, "place"> {
	if (isTauntSlot(slot)) {
		return { place: tauntPlace(slot) };
	}
	return isCosmeticSlot(slot)
		? { place: COSMETIC_SLOTS.indexOf(slot) + 1 }
		: {};
}

/** The slot of a saved random entry, or of the item the game put in one. */
export const randomSlotAt = (
	of: Pick<RandomSlot, "place" | "slot">
): SlotId | undefined =>
	SLOT_IDS.find(
		(id) => savedSlot(id) === of.slot && randomPlace(id).place === of.place
	);

/** The random slots without this one: it holds one item again. */
export function withoutRandom(random: RandomSlots, slot: SlotId): RandomSlots {
	const { [slot]: _off, ...rest } = random;
	return rest;
}

/** The cosmetic slots as the account keeps them: the ones with an item first,
 * then the random ones that have no normal item. */
const cosmeticOrder = ({ kit, random }: Dressed) => [
	...COSMETIC_SLOTS.filter((id) => kit[id]),
	...COSMETIC_SLOTS.filter((id) => !kit[id] && random[id]),
];

/** The loadout with no empty cosmetic slot between two that are in use: the
 * account keeps none, and a random slot moves along with its item. */
export function settled(dressed: Dressed): Dressed {
	const kit: Kit = { ...dressed.kit };
	const random: RandomSlots = { ...dressed.random };
	for (const slot of COSMETIC_SLOTS) {
		delete kit[slot];
		delete random[slot];
	}
	for (const [n, from] of cosmeticOrder(dressed).entries()) {
		const to = COSMETIC_SLOTS[n];
		const item = dressed.kit[from];
		const picks = dressed.random[from];
		if (to && item) {
			kit[to] = item;
		}
		if (to && picks) {
			random[to] = picks;
		}
	}
	return { kit, random };
}

/** Where a slot is once the loadout is saved. An empty cosmetic slot gives the
 * first free one. */
export function settledSlot(dressed: Dressed, slot: SlotId): SlotId {
	if (!isCosmeticSlot(slot)) {
		return slot;
	}
	const used = cosmeticOrder(dressed);
	const at = used.indexOf(slot);
	return COSMETIC_SLOTS[at === -1 ? used.length : at] ?? slot;
}

/** A whole new set of items for a loadout: a random slot keeps the normal item
 * it had, unless the set has that item in another slot. */
export function withNormal(next: Kit, before: Kit, random: RandomSlots): Kit {
	const kit: Kit = { ...next };
	const fixed = SLOT_IDS.filter((slot) => !random[slot]);
	for (const slot of SLOT_IDS) {
		if (!random[slot]) {
			continue;
		}
		const item = before[slot];
		delete kit[slot];
		if (item && !fixed.some((id) => next[id]?.defindex === item.defindex)) {
			kit[slot] = item;
		}
	}
	return kit;
}

/** Whether a taunt slot is random. */
export const randomTaunt = (random: RandomSlots = {}): boolean =>
	TAUNT_SLOTS.some((slot) => random[slot] !== undefined);

/** A random slot as its tile shows it. */
export interface RandomView {
	/** How many items it picks from; undefined while the item list loads. */
	count: number | undefined;
	/** The item it gave at the last spawn. */
	now: KitItem | undefined;
	/** Why it gives the normal item: nothing is selected, or nothing of it can
	 * be worn here. */
	problem?: "empty" | "nothing-fits";
}

export type RandomViews = Partial<Record<SlotId, RandomView>>;

/** The items a random slot set to everything picks from. A weapon and its
 * Australium are one there, medals are left out, and of the Titan taunts only
 * those the player has count. */
export const everything = (
	catalog: ClassCatalog,
	slot: SlotId,
	owned?: ReadonlyMap<number, unknown>
): number =>
	poolFor(catalog, slot).filter(
		({ australium, defindex, entry }) =>
			!(australium || isMedal(entry)) &&
			(!titanTauntOf(defindex) || owned?.has(defindex))
	).length;

const onSamePart = (a: CatalogEntry, b: CatalogEntry): boolean =>
	Boolean(a.r?.length && b.r?.length) && clash(a, b);

/** The hats the player picked for good: no random one may clash with them. */
const fixedHats = (catalog: ClassCatalog, { kit, random }: Dressed) =>
	COSMETIC_SLOTS.flatMap((slot) => {
		const item = random[slot] ? undefined : kit[slot];
		return (item && catalogItem(catalog, item.defindex)) || [];
	});

/** The items of a selection that the slot can give. */
function usable(
	catalog: ClassCatalog,
	slot: SlotId,
	{ items }: SlotRandom,
	owned: ReadonlyMap<number, unknown> | undefined
): CatalogEntry[] {
	return items.flatMap(({ defindex }) => {
		const entry = catalogItem(catalog, defindex);
		const theirs =
			!titanTauntOf(defindex) || owned === undefined || owned.has(defindex);
		return entry?.s === savedSlot(slot) && theirs ? entry : [];
	});
}

/** The item the game put in a random slot, with the look the player gave it. */
function nowIn(
	{ kit, random }: Dressed,
	slot: SlotId,
	now: readonly RandomNow[]
): KitItem | undefined {
	const given = now.find((one) => randomSlotAt(one) === slot);
	if (!given) {
		return;
	}
	const { australium, defindex } = given;
	const item: KitItem = { defindex, ...(australium ? { australium } : {}) };
	const normal = kit[slot];
	return (
		random[slot]?.items.find((one) => sameItem(one, item)) ??
		(normal && sameItem(normal, item) ? normal : item)
	);
}

interface ViewsOf {
	/** Null while the item list loads. */
	catalog: ClassCatalog | null;
	dressed: Dressed;
	/** What the game gave at the last spawn. */
	now?: readonly RandomNow[] | undefined;
	/** The Titan taunts the player has. */
	owned?: ReadonlyMap<number, unknown> | undefined;
}

/** How many items a random slot picks from, and what is wrong with them. */
function picksOf(
	slot: SlotId,
	picks: SlotRandom,
	{ catalog, dressed, owned }: ViewsOf
): Pick<RandomView, "count" | "problem"> {
	if (picks.from === "own" && picks.items.length === 0) {
		return { count: 0, problem: "empty" };
	}
	// No items for the slot at all: its list is not there yet.
	const all = catalog ? everything(catalog, slot, owned) : 0;
	if (!catalog || all === 0) {
		return { count: undefined };
	}
	if (picks.from === "all") {
		return { count: all };
	}
	const items = usable(catalog, slot, picks, owned);
	const hats = isCosmeticSlot(slot) ? fixedHats(catalog, dressed) : [];
	const fits = items.some((item) => !hats.some((hat) => onSamePart(hat, item)));
	return {
		count: items.length,
		...(fits ? {} : { problem: "nothing-fits" }),
	};
}

/** What the tiles of the random slots show. */
export function randomViews(of: ViewsOf): RandomViews {
	const views: RandomViews = {};
	for (const slot of SLOT_IDS) {
		const picks = of.dressed.random[slot];
		if (picks) {
			views[slot] = {
				...picksOf(slot, picks, of),
				now: nowIn(of.dressed, slot, of.now ?? []),
			};
		}
	}
	return views;
}

/** The kit as it looks now: a random slot holds what the game put there last,
 * else its normal item. */
export function shownKit(kit: Kit, views: RandomViews): Kit {
	const shown: Kit = { ...kit };
	for (const slot of SLOT_IDS) {
		const view = views[slot];
		if (view?.now && !view.problem) {
			shown[slot] = view.now;
		}
	}
	return shown;
}

/** What one slot picks from, in a few words: "Random, 1 of 42". */
export function randomNote({ count, problem }: RandomView): string {
	if (problem === "empty") {
		return "Nothing selected";
	}
	if (problem) {
		return "Nothing selected fits";
	}
	return count === undefined ? "Random" : `Random, 1 of ${count}`;
}
