"use client";

// What each class wears in one loadout preset (#1726), for the loadout page.
// A change shows at once, is saved on the account and worn in game from the
// next spawn: the saved loadouts of the TF2 builder, no second kind.

import type { PresetLoadouts } from "@hype/contracts/tf2-creations/index";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { instantView, useInstantSave } from "@/lib/instant-save";
import { presetLoadouts, savePresetLoadout } from "@/lib/tf2/loadouts";

import { LOADOUTS_KEY, PRESET_LOADOUTS_KEY } from "./loadout-keys";
import type { LoadoutPayload } from "./loadout-payload";

export const presetLoadoutsKey = (preset: number) =>
	[...PRESET_LOADOUTS_KEY, preset] as const;

export const presetQuery = (preset: number) => ({
	queryFn: () => presetLoadouts(preset),
	queryKey: presetLoadoutsKey(preset),
	staleTime: 30_000,
});

export const usePresetLoadouts = (preset: number) =>
	useQuery(presetQuery(preset));

interface PresetChange {
	payload: LoadoutPayload;
	preset: number;
}

/** The preset with other items on one class. A class that wore nothing has no
 * name or link until the server gives it one, and a saved loadout stays as it
 * is until Save changes. */
export function withPayload(
	data: PresetLoadouts,
	{ payload }: Pick<PresetChange, "payload">
): PresetLoadouts {
	const before = data.loadouts.find((row) => row.class === payload.class);
	return {
		...data,
		loadouts: [
			...data.loadouts.filter((row) => row !== before),
			{
				class: payload.class,
				name: before?.name ?? "",
				slug: before?.slug ?? "",
				payload,
				saved: before?.saved ? { ...before.saved, changed: true } : null,
			},
		],
	};
}

/** Saves the items of one class in this preset. */
export function useSavePresetLoadout(preset: number) {
	const queryClient = useQueryClient();
	return useInstantSave<PresetChange, PresetLoadouts>({
		failed: () => "Your loadout was not changed",
		refresh: () => {
			queryClient.invalidateQueries({ queryKey: LOADOUTS_KEY });
		},
		save: savePresetLoadout,
		scope: PRESET_LOADOUTS_KEY,
		views: [
			instantView<PresetLoadouts, PresetChange, PresetLoadouts>({
				queryKey: presetLoadoutsKey(preset),
				saved: (_data, _change, answer) => answer,
				show: withPayload,
			}),
		],
	});
}
