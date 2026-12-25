"use client";

// "Open", "Use" or "Equip" in the item popover (#2030), where its Inventory
// link is. A chunk of its own: the popover is in the first load of every page.
import type { ReactNode } from "react";

import { useItemAct } from "@/components/inventory/use-item-act";
import { TileFace } from "./tile-face";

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
	const { act, press } = useItemAct({ itemId });
	if (!act) {
		return link;
	}
	const { name, ...face } = act;
	return (
		<button
			className={className}
			onClick={() => {
				onPress();
				press();
			}}
			title={name}
			type="button"
		>
			<TileFace {...face} detail={detail} />
		</button>
	);
}
