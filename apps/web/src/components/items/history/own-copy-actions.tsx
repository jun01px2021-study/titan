"use client";

import { Button } from "@hype/ui/components/button";

import { ItemActButton } from "@/components/inventory/item-act-button";
import { itemNow } from "@/components/inventory/item-now";
import { useMine } from "@/components/inventory/use-mine";

/**
 * On the page of the viewer's own copy (#2030): open, use or equip it, and
 * its inventory window (sell, gift, name it) without leaving the page.
 */
export function OwnCopyActions({
	copyId,
	itemId,
}: {
	copyId: string;
	itemId: string;
}) {
	const mine = useMine(itemId);
	// Not read yet, or it left the inventory since the page was made.
	if (!mine?.copies) {
		return null;
	}
	return (
		<div className="flex flex-wrap gap-2">
			<ItemActButton copyId={copyId} itemId={itemId} />
			<Button
				onClick={() => itemNow({ copyId, want: "window" })}
				size="sm"
				variant="outline"
			>
				Manage
			</Button>
		</div>
	);
}
