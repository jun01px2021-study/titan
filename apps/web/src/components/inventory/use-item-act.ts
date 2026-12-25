"use client";

// What one press does with an item the player has: open, use or equip it on
// the page they are on (#2030). The item popover and every "you got this"
// window share it.
import type { OwnedWearable } from "@hype/contracts/inventory";
import type { CatalogMine } from "@hype/contracts/item-catalog-schemas";
import {
	type LucideIcon,
	PackageOpenIcon,
	ShirtIcon,
	WandIcon,
} from "lucide-react";

import { useFlags } from "@/hooks/use-flags";
import { itemNow, useWishBusy } from "./item-now";
import { useQuickEquip } from "./quick-equip";
import { useOwnedWearables } from "./use-loadout";
import { useMine } from "./use-mine";

export interface ItemAct {
	icon: LucideIcon;
	label: "Equip" | "Open" | "Use";
	/** In full, for the tooltip and screen readers. */
	name: string;
}

/** What one press does with the player's item; null: nothing. */
export function actOf(
	copy: CatalogMine["copy"] | undefined,
	wearable: OwnedWearable | undefined,
	minor: boolean
): ItemAct | null {
	if (copy?.action === "use") {
		return { icon: WandIcon, label: "Use", name: "Use one you own" };
	}
	if (copy?.action && !(minor && copy.action === "open")) {
		return { icon: PackageOpenIcon, label: "Open", name: "Open one you own" };
	}
	// What is worn already, and a site look, have their own place.
	return wearable && wearable.slots.length > 0 && wearable.worn.length === 0
		? { icon: ShirtIcon, label: "Equip", name: "Equip it in your loadout" }
		: null;
}

/** The action of an item and the press that does it. */
export function useItemAct({
	copyId,
	itemId,
}: {
	/** The copy to act on, and no other. Without it: one of the player's. */
	copyId?: string;
	itemId: string;
}) {
	const { minor } = useFlags();
	const copy = useMine(itemId, copyId)?.copy;
	const wearable = useOwnedWearables()?.items.get(itemId);
	const { busy, equip } = useQuickEquip();
	const working = useWishBusy(copy?.id ?? itemId);
	// A named copy the player no longer has gets no button for another one.
	const act = copyId && !copy ? null : actOf(copy, wearable, minor);
	/** `onLeave` runs before another window opens over this one. */
	const press = (onLeave?: () => void) => {
		if (act?.label !== "Equip") {
			onLeave?.();
			// Without a named copy one is as good as the other: the server picks.
			itemNow({ copyId: copy?.id, itemId, want: "now" });
		} else if (wearable) {
			const worn = { id: copyId ?? wearable.id, itemId };
			equip(worn, wearable.slots, () => {
				// Its window asks for the loadout and the slot.
				onLeave?.();
				itemNow({ copyId: worn.id, want: "window" });
			});
		}
	};
	return { act, busy: busy || working, press };
}
