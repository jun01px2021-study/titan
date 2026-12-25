"use client";

// "Open", "Use" or "Equip" in the item popover (#2030), where its Inventory
// link is. A chunk of its own: the popover is in the first load of every page.
import type { OwnedWearable } from "@hype/contracts/inventory";
import type { CatalogMine } from "@hype/contracts/item-catalog-schemas";
import {
	type LucideIcon,
	PackageOpenIcon,
	ShirtIcon,
	WandIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { itemNow } from "@/components/inventory/item-now";
import { useQuickEquip } from "@/components/inventory/quick-equip";
import { useOwnedWearables } from "@/components/inventory/use-loadout";
import { useMine } from "@/components/inventory/use-mine";
import { useFlags } from "@/hooks/use-flags";
import { TileFace } from "./tile-face";

interface Act {
	icon: LucideIcon;
	label: "Equip" | "Open" | "Use";
	/** In full, for the tooltip and screen readers. */
	name: string;
}

/** What one press does with the player's item; null: only the link. */
export function actOf(
	copy: CatalogMine["copy"] | undefined,
	wearable: OwnedWearable | undefined,
	minor: boolean
): Act | null {
	if (copy?.action === "use") {
		return { icon: WandIcon, label: "Use", name: "Use one you own" };
	}
	if (copy?.action && !(minor && copy.action === "open")) {
		return { icon: PackageOpenIcon, label: "Open", name: "Open one you own" };
	}
	// What is worn already, and a site look, keep the link.
	return wearable && wearable.slots.length > 0 && wearable.worn.length === 0
		? { icon: ShirtIcon, label: "Equip", name: "Equip it in your loadout" }
		: null;
}

export function ActTile({
	className,
	detail,
	itemId,
	link,
	onPress,
}: {
	className: string;
	/** How many the player owns ("x3"). */
	detail: string | undefined;
	itemId: string;
	/** The Inventory link, while there is nothing else to do. */
	link: ReactNode;
	/** Closes the popover. */
	onPress: () => void;
}) {
	const { minor } = useFlags();
	const copy = useMine(itemId)?.copy;
	const wearable = useOwnedWearables()?.items.get(itemId);
	const { equip } = useQuickEquip();
	const act = actOf(copy, wearable, minor);
	if (!act) {
		return link;
	}
	const { name, ...face } = act;
	const press = () => {
		onPress();
		if (act.label !== "Equip") {
			itemNow({ copyId: copy?.id, itemId, want: "now" });
		} else if (wearable) {
			equip(wearable, wearable.slots, () =>
				// Its window asks for the loadout and the slot.
				itemNow({ copyId: wearable.id, want: "window" })
			);
		}
	};
	return (
		<button className={className} onClick={press} title={name} type="button">
			<TileFace {...face} detail={detail} />
		</button>
	);
}
