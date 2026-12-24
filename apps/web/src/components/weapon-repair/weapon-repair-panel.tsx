"use client";

// The Use card of a Weapon Repair Kit you own, in the inspect view (#1658).
import type { InventoryRow } from "@hype/contracts/inventory";
import { WEAPON_KITS, weaponKitKind } from "@hype/contracts/weapon-kits";
import { HammerIcon } from "lucide-react";
import { useState } from "react";

import { ToolCard } from "@/components/tool-items/tool-cards";

import { WeaponRepairPicker } from "./weapon-repair-picker";

/** Nothing for any other item, and nothing on somebody else's kit. */
export function WeaponRepairPanel({
	item,
	owned,
	onDone,
}: {
	item: InventoryRow;
	/** The viewer owns this copy (the inspect view has actions). */
	owned: boolean;
	onDone: () => void;
}) {
	const [open, setOpen] = useState(false);
	if (!owned || weaponKitKind(item.type) !== "repair") {
		return null;
	}
	return (
		<ToolCard
			icon={<HammerIcon aria-hidden className="size-6 shrink-0" />}
			name="Repairs one worn weapon"
			onUse={() => setOpen(true)}
			text="Pick a worn custom weapon and see the exact chances first."
			use={
				<>
					<HammerIcon />
					Use {WEAPON_KITS.repair.type}
				</>
			}
		>
			{open ? (
				<WeaponRepairPicker
					kit={item}
					onClose={() => setOpen(false)}
					onDone={onDone}
				/>
			) : null}
		</ToolCard>
	);
}
