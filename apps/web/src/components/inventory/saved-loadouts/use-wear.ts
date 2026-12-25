"use client";

// Wear (#2031): a loadout from My loadouts, Browse or a shared link goes on
// its class at once, or a whole shared preset on its classes, and Undo puts
// back what they wore.

import type { PresetLoadouts } from "@hype/contracts/tf2-creations/active";
import type { WeaponLoadout } from "@hype/contracts/weapon-loadout";
import { useQueryClient } from "@tanstack/react-query";

import {
	LOADOUTS_KEY,
	PRESET_LOADOUTS_KEY,
} from "@/components/tf2/loadouts/loadout-keys";
import { presetLoadoutsKey } from "@/components/tf2/loadouts/use-preset-loadouts";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { presetLoadouts, wearOnPreset } from "@/lib/tf2/loadouts";
import { toast } from "@/lib/toast";

import { WEAPONS_KEY } from "../use-weapon-loadout";
import {
	undoChange,
	type WearChange,
	withKept,
	withWear,
	wornOn,
} from "./wear-change";

/** One class or many, all of them or none. */
interface WearAll {
	changes: readonly WearChange[];
	preset: number;
}

interface Worn {
	answer: PresetLoadouts;
	/** What the classes wore right before, as the server had it. */
	before: PresetLoadouts;
}

/** What a toast says, for one class or for many. */
const words = (
	{ changes }: WearAll,
	one: (change: WearChange) => string,
	many: (classes: number) => string
): string => {
	const [first] = changes;
	return first && changes.length === 1 ? one(first) : many(changes.length);
};

async function wear({ changes, preset }: WearAll): Promise<Worn> {
	// Read when its turn comes: a pick made just before is in it by then.
	const before = await presetLoadouts(preset);
	return {
		answer: await wearOnPreset(
			preset,
			changes.map((change) => change.wear)
		),
		before,
	};
}

function useWearSave(
	preset: number,
	onSaved: (worn: Worn, all: WearAll) => void
) {
	const queryClient = useQueryClient();
	return useInstantSave<WearAll, Worn>({
		failed: (all) =>
			words(
				all,
				({ cls }) => `The ${cls.name}'s loadout was not changed`,
				() => "No loadout was changed"
			),
		onSaved,
		refresh: () => {
			queryClient.invalidateQueries({ queryKey: LOADOUTS_KEY });
			queryClient.invalidateQueries({ queryKey: WEAPONS_KEY });
		},
		save: wear,
		scope: PRESET_LOADOUTS_KEY,
		views: [
			// An Undo pressed after a switch to another preset changes the one it
			// belongs to, not the one on screen.
			instantView<PresetLoadouts, WearAll, Worn>({
				queryKey: presetLoadoutsKey(preset),
				saved: (data, all, { answer }) =>
					all.preset === preset ? answer : data,
				show: (data, all) =>
					all.preset === preset ? all.changes.reduce(withWear, data) : data,
			}),
			instantView<WeaponLoadout, WearAll>({
				queryKey: WEAPONS_KEY,
				show: (data, { changes }) => changes.reduce(withKept, data),
			}),
		],
	});
}

/** Puts loadouts on classes of the preset at once; the toast has the Undo. */
export function useWear(
	preset: number
): (changes: readonly WearChange[]) => void {
	const undo = useWearSave(preset, (_worn, all) =>
		toast.success(
			words(
				all,
				({ cls }) => `The ${cls.name} wears what they wore before`,
				(classes) => `${classes} classes wear what they wore before`
			)
		)
	);
	const save = useWearSave(preset, ({ before }, all) =>
		toast.success(
			words(
				all,
				({ cls, row }) =>
					`The ${cls.name} now wears ${row?.name || "this loadout"}`,
				(classes) => `${classes} classes now wear this preset`
			),
			{
				action: {
					label: "Undo",
					onClick: () =>
						undo.mutate({
							changes: all.changes.map((change) =>
								undoChange(change, wornOn(before, change.cls.id))
							),
							preset: all.preset,
						}),
				},
			}
		)
	);
	return (changes) => save.mutate({ changes, preset });
}
