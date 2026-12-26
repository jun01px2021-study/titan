"use client";

// Which class the picks of a preset are for (#2024). A chunk of its own: most
// presets are the same for every class.
import { loadoutLayer, presetOfLayer } from "@hype/contracts/loadout-presets";
import {
	WEAPON_CLASSES,
	type WeaponClassId,
} from "@hype/contracts/weapon-loadout";

import { ClassPicker } from "@/components/tf2/class-picker";

import type { LoadoutPresetsResponse } from "./types";

export function PresetClasses({
	at,
	layers,
	onPick,
	preset,
}: {
	at: WeaponClassId | "";
	layers: LoadoutPresetsResponse["layers"];
	/** "" is every class. */
	onPick: (cls: WeaponClassId | "") => void;
	preset: number;
}) {
	const own = Object.entries(layers).flatMap(([layer, picks]) =>
		presetOfLayer(Number(layer)) === preset && picks.length > 0
			? [Number(layer)]
			: []
	);
	return (
		<div className="space-y-2">
			<ClassPicker
				at={at || null}
				filled={WEAPON_CLASSES.filter(({ classType }) =>
					own.includes(loadoutLayer(preset, classType))
				).map(({ id }) => id)}
				onAll={() => onPick("")}
				onPick={onPick}
			/>
			<p className="text-muted-foreground text-xs">
				{at
					? "A faded slot has the item for all classes. Pick another one to change it for this class only."
					: "These items are for every class that has none of its own."}
			</p>
		</div>
	);
}
