"use client";

// What "Use on other classes" reads and saves (#1912): the item lists of all
// nine classes, loaded when they are first needed, what the classes wear, and
// one save for all of them with one Undo.

import { LOADOUT_PRESETS } from "@hype/contracts/loadout-presets";
import type { PresetLoadouts } from "@hype/contracts/tf2-creations/index";
import type {
	PresetChange,
	SavedPresets,
} from "@hype/contracts/tf2-creations/preset-changes";
import type { TauntsFile } from "@hype/contracts/tf2-items/skin";
import {
	WEAPON_CLASSES,
	type WeaponLoadout,
} from "@hype/contracts/weapon-loadout";
import { DEFAULT_ASSET_BASE, fetchCatalog, TF_CLASSES } from "@hype/tf-stage";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { useTauntsFile } from "@/components/tf2/item-look/use-item-look";
import type { SlotId } from "@/components/tf2/loadout-kit";
import {
	LOADOUTS_KEY,
	PRESET_LOADOUTS_KEY,
} from "@/components/tf2/loadouts/loadout-keys";
import {
	presetLoadoutsKey,
	presetQuery,
	withPayload,
} from "@/components/tf2/loadouts/use-preset-loadouts";
import { withTaunts } from "@/components/tf2/taunt-catalog";
import { isTauntSlot } from "@/components/tf2/taunt-slots";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { savePresetLoadouts } from "@/lib/tf2/loadouts";
import { toast } from "@/lib/toast";

import { classWears } from "../class-wear";
import { useWeaponLoadout, WEAPONS_KEY, withPick } from "../use-weapon-loadout";
import { type Catalogs, countText, type Swap } from "./spread-item";

export const ALL_PRESETS: readonly number[] = Array.from(
	{ length: LOADOUT_PRESETS },
	(_, preset) => preset
);

const LISTS = {
	queryFn: async () => {
		const lists = await Promise.all(
			TF_CLASSES.map(
				async (cls) =>
					[cls, await fetchCatalog(DEFAULT_ASSET_BASE, cls)] as const
			)
		);
		return Object.fromEntries(lists) as Catalogs;
	},
	queryKey: ["tf2", "class-lists"],
	staleTime: Number.POSITIVE_INFINITY,
	// Thousands of items that never change: nothing to compare.
	structuralSharing: false,
};

const tauntLists = (lists: Catalogs, taunts: TauntsFile): Catalogs =>
	Object.fromEntries(
		TF_CLASSES.map((cls) => [cls, withTaunts(lists[cls], taunts, cls)])
	) as Catalogs;

/** The item lists of all classes, with the taunts for a taunt slot. They
 * load with the component when `now`, else by `load`. */
export function useClassLists(slot: SlotId, now: boolean) {
	const client = useQueryClient();
	const { data, error, refetch } = useQuery({ ...LISTS, enabled: now });
	const forTaunt = isTauntSlot(slot);
	const taunts = useTauntsFile(forTaunt);
	const file = taunts.data;
	const lists = useMemo(() => {
		if (!forTaunt) {
			return data;
		}
		return data && file ? tauntLists(data, file) : undefined;
	}, [data, file, forTaunt]);
	const load = async (): Promise<Catalogs> => {
		const loaded = await client.fetchQuery(LISTS);
		return file ? tauntLists(loaded, file) : loaded;
	};
	return { error, lists, load, refetch };
}

/** What every class wears in these presets, once all of them are in. */
export function useWears(presets: readonly number[]) {
	const kept = useWeaponLoadout();
	const worn = useQueries({
		queries: presets.map((preset) => presetQuery(preset)),
	});
	const { data } = kept;
	const failed = [kept, ...worn].find(({ error }) => error);
	return {
		error: failed?.error ?? null,
		refetch: () => failed?.refetch(),
		wears:
			data && worn.every((answer) => answer.data)
				? presets.flatMap((preset, index) =>
						classWears(data, worn[index]?.data, preset)
					)
				: undefined,
	};
}

interface SpreadSave {
	/** Under the message. */
	about?: string;
	back: readonly PresetChange[];
	changes: readonly PresetChange[];
	done: string;
}

const presetView = (preset: number) =>
	instantView<PresetLoadouts, SpreadSave, SavedPresets>({
		queryKey: presetLoadoutsKey(preset),
		saved: (data, _vars, { enabled, presets }) => {
			const answer = presets.find((saved) => saved.preset === preset);
			return answer ? { enabled, loadouts: answer.loadouts } : data;
		},
		show: (data, { changes }) =>
			changes
				.filter((change) => change.preset === preset)
				.reduce(withPayload, data),
	});

/** The weapon slots a kept weapon leaves, or comes back to. */
const keptView = instantView<WeaponLoadout, SpreadSave, SavedPresets>({
	queryKey: WEAPONS_KEY,
	show: (data, { changes }) => {
		let next = data;
		for (const { kept = [], payload, preset } of changes) {
			const cls = WEAPON_CLASSES.find(({ id }) => id === payload.class);
			if (cls) {
				for (const pick of kept) {
					next = withPick(next, { ...pick, classType: cls.classType, preset });
				}
			}
		}
		return next;
	},
});

const VIEWS = [...ALL_PRESETS.map(presetView), keptView];

/** What `useSpreadSave` saves for these swaps, and says once it has: "The Team
 * Captain: saved on 8 classes". */
export const saveOf = (
	swaps: readonly Swap[],
	what: string,
	about?: string
): SpreadSave => ({
	about,
	back: swaps.map(({ back }) => back),
	changes: swaps.map(({ change }) => change),
	done: `${what} ${countText(swaps)}`,
});

/** Saves many classes in one request. The page shows it at once; the message
 * that says so has the Undo for all of them. */
export function useSpreadSave() {
	const client = useQueryClient();
	const shared = {
		refresh: () => {
			client.invalidateQueries({ queryKey: LOADOUTS_KEY });
			client.invalidateQueries({ queryKey: WEAPONS_KEY });
		},
		save: ({ changes }: SpreadSave) => savePresetLoadouts(changes),
		scope: PRESET_LOADOUTS_KEY,
		views: VIEWS,
	};
	const undo = useInstantSave<SpreadSave, SavedPresets>({
		...shared,
		failed: () => "Your items were not put back",
		onSaved: () => toast.success("Everything is as it was"),
	});
	return useInstantSave<SpreadSave, SavedPresets>({
		...shared,
		failed: () => "Your loadout was not changed",
		onSaved: (_answer, { about, back, changes, done }) =>
			toast.success(done, {
				action: {
					label: "Undo",
					onClick: () => undo.mutate({ back: changes, changes: back, done }),
				},
				description: about,
			}),
	});
}
