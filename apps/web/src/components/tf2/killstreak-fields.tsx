"use client";

// The killstreak of a weapon in the builder: its tier, and what that tier
// brings: a sheen from Specialized up, a killstreaker (the eye effect) on a
// Professional one.

import { KILLSTREAK_SHEENS } from "@hype/contracts/player-setting-types";
import {
	KILLSTREAKERS,
	type Killstreak,
	killstreakFor,
} from "@hype/contracts/tf2-creations/loadout-item";
import {
	KILLSTREAK_NAMES,
	KILLSTREAK_TIERS,
} from "@hype/contracts/tf2-trading/item-spec";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useId } from "react";

import { LOOK_GRID, LookField } from "./item-look/item-look";
import { type KitItem, type WeaponSlot, withKillstreak } from "./loadout-kit";

const TIERS = KILLSTREAK_TIERS.map((tier) => ({
	label: KILLSTREAK_NAMES[tier] || "No killstreak",
	value: String(tier),
}));
const SHEENS = KILLSTREAK_SHEENS.map((name, id) => ({
	label: id === 0 ? "No sheen" : name,
	value: String(id),
}));
const EYES = [
	{ label: "No killstreaker", value: "0" },
	...KILLSTREAKERS.map(({ id, name }) => ({ label: name, value: String(id) })),
];

/** A choice as the item keeps it: "0" is none. */
const chosen = (value: string): number | undefined =>
	Number(value) || undefined;

export function KillstreakFields({
	onChange,
	pick,
	slot,
}: {
	onChange: (next: KitItem) => void;
	pick: KitItem;
	slot: WeaponSlot;
}) {
	const id = useId();
	const { killstreak, killstreaker, sheen } = pick;
	// What this tier can have, asked of the rule the server checks by.
	const can = killstreakFor(slot, {
		killstreak,
		killstreaker: KILLSTREAKERS[0]?.id,
		sheen: 1,
	});
	const change = (next: Killstreak) =>
		onChange(
			withKillstreak(slot, pick, { killstreak, killstreaker, sheen, ...next })
		);
	return (
		<div className={LOOK_GRID}>
			<LookField id={`${id}-tier`} label="Killstreak">
				<OptionSelect
					id={`${id}-tier`}
					onValueChange={(next) => change({ killstreak: chosen(next) })}
					options={TIERS}
					value={String(killstreak ?? 0)}
				/>
			</LookField>
			{can.sheen === undefined ? null : (
				<LookField id={`${id}-sheen`} label="Sheen">
					<OptionSelect
						id={`${id}-sheen`}
						onValueChange={(next) => change({ sheen: chosen(next) })}
						options={SHEENS}
						value={String(sheen ?? 0)}
					/>
				</LookField>
			)}
			{can.killstreaker === undefined ? null : (
				<LookField id={`${id}-eyes`} label="Killstreaker">
					<OptionSelect
						id={`${id}-eyes`}
						onValueChange={(next) => change({ killstreaker: chosen(next) })}
						options={EYES}
						value={String(killstreaker ?? 0)}
					/>
				</LookField>
			)}
		</div>
	);
}
