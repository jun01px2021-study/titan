"use client";

// Picks an unusual effect by name, for a wanted item or for the search of the
// open trades: the shared long list (a menu, a drawer on phones) over the
// effects the server's catalog has.

import type { EffectKind } from "@hype/contracts/tf2-items/skin";
import { useMemo } from "react";

import { LookSelect } from "../item-look/look-select";
import { useEffects } from "./use-trades";

/** An effect as it is picked: its id for the board, its name to show. */
export interface PickedEffect {
	id: number;
	name: string;
}

const KIND_NOTES: Readonly<Record<EffectKind, string>> = {
	hat: "Hats",
	taunt: "Taunts",
	weapon: "Weapons",
};

export function EffectSelect({
	id,
	kinds,
	onPick,
	value,
}: {
	id: string;
	/** Whose effects to list; more than one says which is which. */
	kinds: readonly EffectKind[];
	onPick: (effect: PickedEffect | null) => void;
	value: number | null;
}) {
	const effects = useEffects();
	const options = useMemo(
		() =>
			(effects.data ?? [])
				.filter((effect) => kinds.includes(effect.kind))
				.map((effect) => ({
					id: effect.id,
					name: effect.name,
					note: kinds.length > 1 ? KIND_NOTES[effect.kind] : undefined,
				})),
		[effects.data, kinds]
	);
	return (
		<LookSelect
			disabled={effects.isPending}
			id={id}
			label="Unusual effect"
			none="Any effect"
			onPick={(picked) => {
				const effect = options.find((option) => option.id === picked);
				onPick(effect ? { id: effect.id, name: effect.name } : null);
			}}
			options={options}
			placeholder={effects.isError ? "Effects didn't load" : "Any effect"}
			search="Search effects"
			value={value ?? undefined}
		/>
	);
}
