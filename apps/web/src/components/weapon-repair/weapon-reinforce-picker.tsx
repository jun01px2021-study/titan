"use client";

import {
	DURABILITY_LIMIT_PERCENT,
	REINFORCE_PERCENT,
	reinforcedDurability,
} from "@hype/contracts/weapon-kits";
import { weaponWearPercent } from "@hype/contracts/weapon-wear";
import { ShieldPlusIcon } from "lucide-react";

import {
	type KitPickerProps,
	KitResult,
	WeaponKitPicker,
} from "./weapon-kit-picker";
import {
	type ReinforceAnswer,
	reinforceWeapon,
	type WearingWeapon,
} from "./weapon-repair-api";

/** "100% now, 150% after", with the durability itself. */
function ReinforcePreview({ weapon }: { weapon: WearingWeapon }) {
	const { left, max, percent } = weapon.wear;
	const after = reinforcedDurability(left, max) ?? left;
	const rows = [
		{ label: "Now", left, percent },
		{
			label: "After the kit",
			left: after,
			percent: weaponWearPercent(after, max),
		},
	];
	return (
		<dl className="grid grid-cols-2 gap-3 text-sm tabular-nums">
			{rows.map((row) => (
				<div className="border-border/60 border-t pt-2" key={row.label}>
					<dt className="text-muted-foreground text-xs">{row.label}</dt>
					<dd className="font-semibold text-lg">{row.percent}%</dd>
					<dd className="text-muted-foreground text-xs">
						{row.left} durability
					</dd>
				</div>
			))}
		</dl>
	);
}

/** Using a Weapon Reinforcement Kit (#1844): durability over 100%, without a chance to fail. */
export function WeaponReinforcePicker(props: KitPickerProps) {
	return (
		<WeaponKitPicker<ReinforceAnswer>
			{...props}
			busy={"Reinforcing\u2026"}
			button="Reinforce this weapon"
			description={`It never fails: the weapon gets ${REINFORCE_PERCENT}% more durability, up to ${DURABILITY_LIMIT_PERCENT}%. The extra wears off first, and the kit is used up.`}
			empty="You have no custom weapon this kit works on. Repair a worn weapon to 100% first. It does not work on broken weapons, the weapons of Legends, or past the limit."
			icon={<ShieldPlusIcon aria-hidden className="size-5" />}
			kind="reinforce"
			pick="Pick the weapon to reinforce."
			preview={(weapon) => <ReinforcePreview weapon={weapon} />}
			result={(answer) => (
				<KitResult
					after={answer.reinforcement.after}
					answer={answer}
					before={`It was at ${answer.reinforcement.before.percent}%.`}
					title="Reinforced"
				/>
			)}
			spend={reinforceWeapon}
		/>
	);
}
