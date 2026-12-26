"use client";

// Randomize and Fetch my loadout on the loadout page (#2031): a whole set of
// items goes on the class in one save. Kept weapons go first in game, so the
// ones in the way of its weapons leave their slots, and come back when the
// items that were on before do.

import type { PresetLoadouts } from "@hype/contracts/tf2-creations/active";
import { keptWeaponSlot } from "@hype/contracts/tf2-creations/loadout-item";
import type {
	PresetChange,
	SavedPresets,
} from "@hype/contracts/tf2-creations/preset-changes";
import {
	LOADOUT_WEAPON_SLOTS,
	type WeaponClass,
	type WeaponLoadout,
} from "@hype/contracts/weapon-loadout";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import type { Kit } from "@/components/tf2/loadout-kit";
import type { LoadoutLink } from "@/components/tf2/loadout-link";
import {
	LOADOUTS_KEY,
	PRESET_LOADOUTS_KEY,
} from "@/components/tf2/loadouts/loadout-keys";
import { kitPayload } from "@/components/tf2/loadouts/loadout-payload";
import {
	presetLoadoutsKey,
	withPayload,
} from "@/components/tf2/loadouts/use-preset-loadouts";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { savePresetLoadouts } from "@/lib/tf2/loadouts";

import { pickedIn, WEAPONS_KEY, withPick } from "../use-weapon-loadout";

export type KeptPicks = NonNullable<PresetChange["kept"]>;

interface KitChange {
	classType: number;
	kept: KeptPicks;
	payload: PresetChange["payload"];
	preset: number;
}

/** The kept weapon of every slot of the class, null for none. */
export const keptPicks = (
	data: WeaponLoadout,
	{ classType }: WeaponClass,
	preset: number
): KeptPicks =>
	LOADOUT_WEAPON_SLOTS.map(({ slot }) => ({
		inventoryId: pickedIn(data, { classType, preset, slot }),
		slot,
	}));

/** Takes the kept weapons out of the slots that these items or random slots
 * fill. */
export const madeRoom = (
	picks: KeptPicks,
	cls: WeaponClass,
	{ items, random = [] }: PresetChange["payload"]
): KeptPicks =>
	picks
		.filter(
			({ inventoryId, slot }) =>
				inventoryId !== null &&
				[...items, ...random].some(
					(item) => item.slot === keptWeaponSlot(cls.id, slot)
				)
		)
		.map(({ slot }) => ({ inventoryId: null, slot }));

export function useOpenKit({
	cls,
	loadout,
	preset,
}: {
	cls: WeaponClass;
	/** What the class wears now. */
	loadout: LoadoutLink;
	preset: number;
}): (next: LoadoutLink) => void {
	const queryClient = useQueryClient();
	const now = useRef(loadout);
	useEffect(() => {
		now.current = loadout;
	});
	// The kept weapons that were in hand with a set of items: an Undo opens
	// that very set again.
	const [keptWith] = useState(() => new WeakMap<Kit, KeptPicks>());
	const { mutate } = useInstantSave<KitChange, SavedPresets>({
		failed: () => `The ${cls.name}'s loadout was not changed`,
		refresh: () => {
			queryClient.invalidateQueries({ queryKey: LOADOUTS_KEY });
			queryClient.invalidateQueries({ queryKey: WEAPONS_KEY });
		},
		save: ({ kept, payload, preset: on }) =>
			savePresetLoadouts([{ kept, payload, preset: on }]),
		scope: PRESET_LOADOUTS_KEY,
		views: [
			instantView<PresetLoadouts, KitChange, SavedPresets>({
				queryKey: presetLoadoutsKey(preset),
				saved: (data, change, { enabled, presets }) => {
					const answer = presets.find((one) => one.preset === change.preset);
					return answer ? { enabled, loadouts: answer.loadouts } : data;
				},
				show: withPayload,
			}),
			instantView<WeaponLoadout, KitChange>({
				queryKey: WEAPONS_KEY,
				show: (data, { classType, kept, preset: on }) =>
					kept.reduce(
						(shown, pick) =>
							withPick(shown, { ...pick, classType, preset: on }),
						data
					),
			}),
		],
	});

	return ({ held, kit, random }) => {
		const next = kit ?? {};
		const payload = kitPayload(cls.id, held, next, random);
		const weapons = queryClient.getQueryData<WeaponLoadout>(WEAPONS_KEY);
		const picks = weapons ? keptPicks(weapons, cls, preset) : [];
		const back = keptWith.get(next);
		if (now.current.kit) {
			keptWith.set(now.current.kit, picks);
		}
		mutate({
			classType: cls.classType,
			kept: back ?? madeRoom(picks, cls, payload),
			payload,
			preset,
		});
	};
}
