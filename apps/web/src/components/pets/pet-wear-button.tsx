"use client";

import type { ItemDef } from "@hype/contracts/inventory";
import { PET_SLOT_ID } from "@hype/contracts/pets";
import { Button } from "@hype/ui/components/button";
import { ShirtIcon } from "lucide-react";

import { loadoutName, presetName } from "@/components/inventory/equip-words";
import { slotsIn } from "@/components/inventory/loadout-changes";
import { useLoadout, useSaveSlots } from "@/components/inventory/use-loadout";
import { toast } from "@/lib/toast";

/** Put this pet on in the loadout in use, or take it off. */
export function PetWearButton({
	copyId,
	item,
	worn,
}: {
	/** The pet itself: its row in the inventory. */
	copyId: string;
	item: ItemDef;
	worn: boolean;
}) {
	const loadout = useLoadout();
	const save = useSaveSlots((_answers, { changes, preset: saved }) => {
		const where = loadoutName(presetName(loadout.data?.presets, saved));
		toast.success(
			changes[0]?.body
				? `Your pet is on in ${where}`
				: `Your pet is off in ${where}`
		);
	});
	const preset = loadout.data?.activePreset ?? 0;
	const slot =
		loadout.data &&
		slotsIn(loadout.data, preset).find((one) => one.slot === PET_SLOT_ID);
	const wear = () => {
		if (slot) {
			const body = worn ? null : { inventoryId: copyId };
			save.mutate({
				changes: [{ body, item, itemId: item.itemId, slot }],
				preset,
			});
		}
	};
	if (loadout.error && !loadout.data) {
		return (
			<Button
				busy={loadout.isFetching}
				onClick={() => loadout.refetch()}
				size="sm"
				variant="outline"
			>
				Load your loadout again
			</Button>
		);
	}
	return (
		<Button
			busy={loadout.isPending || save.isPending}
			disabled={!slot}
			onClick={wear}
			size="sm"
			variant={worn ? "outline" : "default"}
		>
			<ShirtIcon />
			{worn ? "Take off" : "Put on"}
		</Button>
	);
}
