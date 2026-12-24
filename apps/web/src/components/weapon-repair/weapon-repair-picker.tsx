"use client";

import { REPAIR_RESULTS } from "@hype/contracts/weapon-kits";
import { HammerIcon } from "lucide-react";

import { wearText } from "@/components/items/weapon-wear";

import { RepairChances } from "./repair-chances";
import {
	type KitPickerProps,
	KitResult,
	WeaponKitPicker,
} from "./weapon-kit-picker";
import { type RepairAnswer, repairWeapon } from "./weapon-repair-api";

/** What came out, with the durability before and after. */
function RepairResultView({ answer }: { answer: RepairAnswer }) {
	const { after, before, outcome } = answer.repair;
	return (
		<KitResult
			after={after}
			answer={answer}
			before={outcome === "failed" ? null : `It was ${wearText(before)}.`}
			title={REPAIR_RESULTS[outcome].label}
		/>
	);
}

/** Using a Weapon Repair Kit (#1658): the exact chances show for the picked weapon. */
export function WeaponRepairPicker(props: KitPickerProps) {
	return (
		<WeaponKitPicker<RepairAnswer>
			{...props}
			busy={"Repairing\u2026"}
			button="Repair this weapon"
			description="The kit is used up each time, also when the repair fails. A failed repair never damages your weapon."
			empty="You have no worn custom weapon. A kit does not work on weapons at full durability, broken ones or the weapons of Legends."
			icon={<HammerIcon aria-hidden className="size-5" />}
			kind="repair"
			pick="Pick the weapon to repair."
			preview={(weapon) => <RepairChances weapon={weapon} />}
			result={(answer) => <RepairResultView answer={answer} />}
			spend={repairWeapon}
		/>
	);
}
