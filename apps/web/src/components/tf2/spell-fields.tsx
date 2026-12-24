"use client";

// The Halloween spells of an item in the builder: one select for each kind of
// spell the item can hold, as an item has one spell of a kind.

import {
	type LoadoutSpell,
	spellsFor,
} from "@hype/contracts/tf2-creations/spells";
import type { TfClass } from "@hype/tf-stage";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useId } from "react";

import { LOOK_GRID, LookField } from "./item-look/item-look";
import { type KitItem, type SlotId, savedSlot, withSpell } from "./loadout-kit";

/** What each kind of spell is called, by the TF2 attribute it sets. */
const KINDS: Readonly<Record<number, string>> = {
	1004: "Paint spell",
	1005: "Footprints",
	1006: "Voice spell",
	1007: "Explosion spell",
	1008: "Flame spell",
	1009: "Kill spell",
};

function byKind(spells: readonly LoadoutSpell[]): [number, LoadoutSpell[]][] {
	const kinds = new Map<number, LoadoutSpell[]>();
	for (const spell of spells) {
		kinds.set(spell.attribute, [...(kinds.get(spell.attribute) ?? []), spell]);
	}
	return [...kinds];
}

export function SpellFields({
	cls,
	onChange,
	pick,
	slot,
}: {
	cls: TfClass;
	onChange: (next: KitItem) => void;
	pick: KitItem;
	slot: SlotId;
}) {
	const id = useId();
	const kinds = byKind(spellsFor(cls, savedSlot(slot)));
	if (kinds.length === 0) {
		return null;
	}
	return (
		<fieldset className="min-w-0 space-y-2">
			<legend className="font-medium text-sm">Halloween spells</legend>
			<div className={LOOK_GRID}>
				{kinds.map(([attribute, spells]) => (
					<LookField
						id={`${id}-${attribute}`}
						key={attribute}
						label={KINDS[attribute] ?? "Spell"}
					>
						<OptionSelect
							id={`${id}-${attribute}`}
							onValueChange={(next) =>
								onChange(
									withSpell(
										pick,
										attribute,
										spells.find((spell) => spell.id === next)?.id
									)
								)
							}
							options={[
								{ label: "No spell", value: "" },
								...spells.map((spell) => ({
									label: spell.name,
									value: spell.id,
								})),
							]}
							value={
								spells.find((spell) => pick.spells?.includes(spell.id))?.id ??
								""
							}
						/>
					</LookField>
				))}
			</div>
		</fieldset>
	);
}
