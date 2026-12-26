"use client";

import { Button } from "@hype/ui/components/button";
import { ShirtIcon, SlidersHorizontalIcon } from "lucide-react";
import { useT } from "@/i18n/provider";

import { type EquipCopy, useQuickEquip } from "./quick-equip";
import type { LoadoutSlotDef } from "./types";

/**
 * Equip in the item window (#2030): one press puts the copy on. The small
 * button beside it lets the player choose the loadout and the slot.
 */
export function EquipAction({
	choosing,
	copy,
	onChoose,
	onDone,
	slots,
}: {
	choosing: boolean;
	copy: EquipCopy;
	/** Shows or hides the choice. */
	onChoose: (show: boolean) => void;
	onDone: () => void;
	slots: LoadoutSlotDef[];
}) {
	const t = useT();
	const { busy, equip } = useQuickEquip();
	const fits = slots.map(({ slot }) => slot);
	return (
		<>
			<Button
				busy={busy}
				onClick={() => equip(copy, fits, () => onChoose(true), onDone)}
				size="sm"
				variant="outline"
			>
				<ShirtIcon />
				{t("Equip")}
			</Button>
			<Button
				aria-expanded={choosing}
				onClick={() => onChoose(!choosing)}
				size="icon-sm"
				title={t("Choose the loadout and slot")}
				variant={choosing ? "secondary" : "outline"}
			>
				<SlidersHorizontalIcon />
			</Button>
		</>
	);
}
