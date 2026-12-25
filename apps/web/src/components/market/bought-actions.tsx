"use client";

import {
	EquipButton,
	type EquipItem,
} from "@/components/inventory/equip-button";
import { ItemNowButton } from "@/components/inventory/item-now-button";
import { useMine } from "@/components/inventory/use-mine";
import type { MarketItem } from "./types";

/** Open, use or equip what was just bought on the Marketplace (#2030). */
export function BoughtActions({
	item,
	onEquip,
}: {
	item: MarketItem;
	onEquip: (item: EquipItem) => void;
}) {
	const mine = useMine(item.id);
	// Next to other copies, one with an effect or a shine is picked by hand:
	// Equip could put on another than the one just bought.
	const same = mine?.copies === 1 || !(item.unusual || item.shiny);
	return (
		<>
			<ItemNowButton copy={mine?.copy} size="lg" />
			{same ? (
				<EquipButton
					item={{
						function: item.effect ?? null,
						image: item.image,
						itemId: item.id,
						legacyId: typeof item.legacyId === "number" ? item.legacyId : null,
						name: item.name,
						quality: item.quality,
						type: item.type,
					}}
					onEquip={onEquip}
					size="lg"
					variant="default"
				/>
			) : null}
		</>
	);
}
