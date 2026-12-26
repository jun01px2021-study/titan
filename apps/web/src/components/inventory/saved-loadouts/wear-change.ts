// Putting a saved or shared loadout on a class of a preset, and taking it off
// again: what is sent, and what the page shows until the answer comes. No
// React here.

import type {
	PresetLoadout,
	PresetLoadouts,
} from "@hype/contracts/tf2-creations/active";
import { keptWeaponSlot } from "@hype/contracts/tf2-creations/loadout-item";
import type { Wear } from "@hype/contracts/tf2-creations/wear";
import {
	LOADOUT_WEAPON_SLOTS,
	type WeaponClass,
	type WeaponClassId,
	type WeaponLoadout,
} from "@hype/contracts/weapon-loadout";

import type { LoadoutSummary } from "@/components/tf2/loadouts/loadout-queries";

import { pickedIn, withPick } from "../use-weapon-loadout";

type KeptPicks = NonNullable<Wear["kept"]>;

/** A loadout to wear: one with a code, or the items of a link without one. */
export type WornRow = Pick<LoadoutSummary, "name" | "payload"> &
	Partial<Pick<LoadoutSummary, "slug" | "visibility">>;

export interface WearChange {
	/** The kept weapons that made room, for the way back. */
	back: KeptPicks;
	cls: WeaponClass;
	preset: number;
	/** What the class wears from now on; null for the player's own items. */
	row: PresetLoadout | null;
	wear: Wear;
}

export const wornOn = (
	data: PresetLoadouts,
	cls: WeaponClassId
): PresetLoadout | null =>
	data.loadouts.find((row) => row.class === cls) ?? null;

/** The preset with this change in it. */
export const withWear = (
	data: PresetLoadouts,
	{ cls, row }: WearChange
): PresetLoadouts => ({
	...data,
	loadouts: [
		...data.loadouts.filter((one) => one.class !== cls.id),
		...(row ? [row] : []),
	],
});

/** The kept weapons with this change in them. */
export const withKept = (
	data: WeaponLoadout,
	{ cls: { classType }, preset, wear }: WearChange
): WeaponLoadout =>
	(wear.kept ?? []).reduce(
		(now, pick) => withPick(now, { ...pick, classType, preset }),
		data
	);

/** Wearing a loadout from a list. A kept weapon goes first in game, so the
 * ones in the way of its weapons leave their slots. */
export function wearChange({
	cls,
	kept,
	mine,
	preset,
	row: { name, payload, slug, visibility },
}: {
	cls: WeaponClass;
	kept: WeaponLoadout;
	/** One of the viewer's own: worn itself. Of another player's they wear a
	 * copy, which is in no list until they save it. */
	mine: boolean;
	preset: number;
	row: WornRow;
}): WearChange {
	const slots = LOADOUT_WEAPON_SLOTS.filter(({ slot }) =>
		[...payload.items, ...(payload.random ?? [])].some(
			(item) => item.slot === keptWeaponSlot(cls.id, slot)
		)
	).map(({ slot }) => ({
		inventoryId: pickedIn(kept, { classType: cls.classType, preset, slot }),
		slot,
	}));
	const cleared = slots.map(({ slot }) => ({ inventoryId: null, slot }));
	return {
		back: slots.filter(({ inventoryId }) => inventoryId !== null),
		cls,
		preset,
		row: {
			class: cls.id,
			name,
			payload,
			saved:
				mine && slug && visibility
					? { changed: false, name, slug, visibility }
					: null,
			slug: mine && slug ? slug : "",
		},
		wear: slug
			? { class: cls.id, kept: cleared, slug }
			: { kept: cleared, ...(name ? { name } : {}), payload },
	};
}

/** Undo: the class wears what it wore before, kept weapons and unsaved picks
 * included. */
export function undoChange(
	{ back, cls, preset }: WearChange,
	former: PresetLoadout | null
): WearChange {
	const base = { class: cls.id, kept: back };
	const undo = { back: [], cls, preset, row: former };
	if (!former) {
		return { ...undo, wear: { ...base, slug: null } };
	}
	const { saved, slug } = former;
	return {
		...undo,
		wear:
			saved?.slug === slug
				? { ...base, slug }
				: { ...base, from: saved?.slug ?? null, slug },
	};
}
