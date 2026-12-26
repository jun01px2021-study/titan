// What the slots of a class show on the loadout page next to its TF2 picks
// (#1349, #1726): the kept weapons in use, the player's own Steam items, the
// weapon in their hands, and what the search finds a slot by. No React here.

import type { WeaponCounts } from "@hype/contracts/tf2-creations/active";
import type { PresetLoadouts } from "@hype/contracts/tf2-creations/index";
import type { EquippedItem, EquippedPosition } from "@hype/contracts/tf2-steam";
import {
	LOADOUT_WEAPON_SLOTS,
	type WeaponClass,
	type WeaponClassId,
	type WeaponCopy,
	type WeaponLoadout,
} from "@hype/contracts/weapon-loadout";
import type { ClassCatalog } from "@hype/tf-stage";

import { kitEntry } from "@/components/tf2/gold-items";
import { wornName } from "@/components/tf2/item-quality";
import {
	COSMETIC_SLOTS,
	type Kit,
	type KitItem,
	type SlotId,
	slotKind,
	slotsFor,
} from "@/components/tf2/loadout-kit";
import type { SlotStandIn } from "@/components/tf2/loadout-slots";
import type { RandomViews } from "@/components/tf2/random-slots";
import { rankedName, strangeLook } from "@/components/tf2/strange-pick";

import { keptIn, wornBy } from "./class-wear";
import type { ClassSlot } from "./loadout-filter";
import { keptStandIn, ownStandIn } from "./loadout-stand-ins";
import { positionOf, type useOwnTf2Weapons } from "./own-tf2-weapons";
import { ownCosmetics } from "./weapon-merc-spec";

type OwnItems = ReturnType<typeof useOwnTf2Weapons>["data"];

/** What the slots show that is not a TF2 pick: the kept weapons in use, and
 * the player's own Steam items in the slots left empty. */
export function standInsOf({
	catalog,
	inUse,
	items,
	kit,
	views = {},
}: {
	catalog: ClassCatalog | null;
	inUse: (slot: SlotId) => WeaponCopy | null;
	items: readonly EquippedItem[];
	/** With what the random slots hold now. */
	kit: Kit;
	views?: RandomViews;
}): Partial<Record<SlotId, SlotStandIn>> {
	const shown: Partial<Record<SlotId, SlotStandIn>> = {};
	// A random slot holds their own item only while it has nothing to pick.
	const isOpen = (slot: SlotId) =>
		!(kit[slot] || (views[slot] && !views[slot].problem));
	for (const slot of ["primary", "secondary", "melee", "pda2"] as const) {
		const copy = inUse(slot);
		const own = items.find((item) => item.position === slot);
		if (copy) {
			shown[slot] = keptStandIn(copy);
		} else if (own && isOpen(slot)) {
			shown[slot] = ownStandIn(own, catalog);
		}
	}
	const empty = COSMETIC_SLOTS.filter(isOpen);
	for (const [n, item] of ownCosmetics(catalog, items, kit).entries()) {
		const slot = empty[n];
		if (slot) {
			shown[slot] = ownStandIn(item, catalog);
		}
	}
	return shown;
}

/** The name of the weapon in the player's hands. */
export function handsOf({
	catalog,
	copy,
	counts,
	own,
	pick,
	slot,
}: {
	catalog: ClassCatalog | null;
	copy: WeaponCopy | null;
	counts: WeaponCounts | undefined;
	own: EquippedItem | undefined;
	pick: KitItem | undefined;
	slot: SlotId;
}): string {
	if (copy) {
		return copy.name;
	}
	const picked = pick && catalog ? kitEntry(catalog, pick) : undefined;
	return pick && picked
		? rankedName(wornName(pick, picked.n), strangeLook(slot, pick, counts))
		: (own?.name ?? "the stock weapon");
}

/** The models of the kept weapons in use, by weapon slot. */
export const keptModelsOf = (
	cls: WeaponClassId,
	inUse: (of: EquippedPosition) => WeaponCopy | null
) =>
	Object.fromEntries(
		LOADOUT_WEAPON_SLOTS.flatMap(({ slot: place }) => {
			const copy = inUse(positionOf(cls, place));
			return copy ? [[place, copy.defindex]] : [];
		})
	);

/** What a slot is found by besides its name. */
const KIND_WORDS = {
	cosmetic: "Hat",
	taunt: "",
	weapon: "Weapon",
} as const;

/** The slots of a class as the search and the filter see them. */
export function searchableSlots(
	kept: WeaponLoadout,
	worn: PresetLoadouts | undefined,
	own: OwnItems,
	preset: number
) {
	return (cls: WeaponClass): ClassSlot<SlotId>[] => {
		const { kit, random } = wornBy(worn, cls.id);
		return slotsFor(cls.id, kit, true).map(({ id, name }) => {
			const copy = keptIn(kept, cls, preset, id).inUse;
			const picked = Boolean(kit[id] || random[id]);
			const mine = picked
				? undefined
				: own?.[cls.id].find((item) => item.position === id);
			return {
				filled: Boolean(copy) || picked,
				id,
				name: copy?.name ?? (random[id] ? "Random" : mine?.name),
				quality: copy?.quality,
				words: `${name} ${KIND_WORDS[slotKind(id)]}`,
			};
		});
	};
}
