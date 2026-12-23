"use client";

import type { WeaponCopy, WeaponLoadout } from "@hype/contracts/weapon-loadout";
import { DEFAULT_ASSET_BASE, iconUrl } from "@hype/tf-stage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { INVENTORY_KEY } from "./hooks";

export const WEAPONS_KEY = [...INVENTORY_KEY, "loadout-weapons"] as const;

/** The picture of a kept weapon: TF2's own icon of it. */
export const weaponImage = (copy: WeaponCopy): string =>
	copy.icon ? iconUrl(DEFAULT_ASSET_BASE, copy.icon) : "";

/** One weapon slot of one class in one preset. */
export interface WeaponPlace {
	classType: number;
	preset: number;
	slot: number;
}

/** A kept weapon for that slot, or null for the player's own TF2 weapon. */
export interface WeaponChange extends WeaponPlace {
	inventoryId: string | null;
}

const savePath = ({ classType, preset, slot }: WeaponPlace): string =>
	`/api/inventory/loadout/${preset}/weapons/${classType}/${slot}`;

/** The copy picked for a slot, or null for the player's own TF2 weapon. */
export const pickedIn = (
	data: WeaponLoadout,
	{ classType, preset, slot }: WeaponPlace
): string | null =>
	data.presets
		.find((p) => p.preset === preset)
		?.picks.find((p) => p.classType === classType && p.slot === slot)
		?.inventoryId ?? null;

/** The same data with one slot changed. */
export function withPick(
	data: WeaponLoadout,
	{ classType, inventoryId, preset, slot }: WeaponChange
): WeaponLoadout {
	const before = data.presets.find((p) => p.preset === preset)?.picks ?? [];
	const picks = before.filter(
		(p) => p.classType !== classType || p.slot !== slot
	);
	if (inventoryId) {
		picks.push({ classType, inventoryId, slot });
	}
	return {
		...data,
		presets: [
			...data.presets.filter((p) => p.preset !== preset),
			{ picks, preset },
		],
	};
}

/** Every kept weapon of the player, and which ones each preset uses. */
export const useWeaponLoadout = () =>
	useQuery({
		queryFn: () => api.get<WeaponLoadout>("/api/inventory/loadout/weapons"),
		queryKey: WEAPONS_KEY,
	});

const WEAPON_VIEWS = [
	instantView<WeaponLoadout, WeaponChange>({
		queryKey: WEAPONS_KEY,
		show: withPick,
	}),
];

/**
 * Saves one slot. The page changes at once; when the save fails that slot
 * goes back to what it was, and a toast says why. Saves go out one after the
 * other, so quick changes land in the order they were made.
 */
export function useSetWeapon() {
	const queryClient = useQueryClient();
	return useInstantSave<WeaponChange, unknown>({
		failed: () => "Your weapon slot was not changed",
		refresh: () => {
			queryClient.invalidateQueries({ queryKey: WEAPONS_KEY });
		},
		save: ({ inventoryId, ...place }) =>
			api.put(savePath(place), { inventoryId }),
		scope: WEAPONS_KEY,
		views: WEAPON_VIEWS,
	});
}
