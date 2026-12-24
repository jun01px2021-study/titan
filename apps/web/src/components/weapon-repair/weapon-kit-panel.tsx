"use client";

// The Use card of a weapon kit you own, in the inspect view (#1658, #1844).
import type { InventoryRow } from "@hype/contracts/inventory";
import {
	WEAPON_KITS,
	type WeaponKitKind,
	weaponKitKind,
} from "@hype/contracts/weapon-kits";
import { HammerIcon, type LucideIcon, ShieldPlusIcon } from "lucide-react";
import { type ComponentType, useState } from "react";

import { ToolCard } from "@/components/tool-items/tool-cards";

import type { KitPickerProps } from "./weapon-kit-picker";
import { WeaponReinforcePicker } from "./weapon-reinforce-picker";
import { WeaponRepairPicker } from "./weapon-repair-picker";

interface KitCard {
	Icon: LucideIcon;
	name: string;
	Picker: ComponentType<KitPickerProps>;
	text: string;
}

const CARDS: Readonly<Record<WeaponKitKind, KitCard>> = {
	reinforce: {
		Icon: ShieldPlusIcon,
		name: "Reinforces one weapon",
		Picker: WeaponReinforcePicker,
		text: "Pick a custom weapon at full durability and add 50% on top.",
	},
	repair: {
		Icon: HammerIcon,
		name: "Repairs one worn weapon",
		Picker: WeaponRepairPicker,
		text: "Pick a worn custom weapon and see the exact chances first.",
	},
};

/** Nothing for any other item, and nothing on somebody else's kit. */
export function WeaponKitPanel({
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
	const kind = weaponKitKind(item.type);
	if (!(owned && kind)) {
		return null;
	}
	const { Icon, name, Picker, text } = CARDS[kind];
	return (
		<ToolCard
			icon={<Icon aria-hidden className="size-6 shrink-0" />}
			name={name}
			onUse={() => setOpen(true)}
			text={text}
			use={
				<>
					<Icon />
					Use {WEAPON_KITS[kind].type}
				</>
			}
		>
			{open ? (
				<Picker kit={item} onClose={() => setOpen(false)} onDone={onDone} />
			) : null}
		</ToolCard>
	);
}
