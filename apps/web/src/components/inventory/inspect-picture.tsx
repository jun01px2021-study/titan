import { HeadStage } from "@/components/bounty-heads/head-art";
import { headLabel } from "@/components/bounty-heads/head-text";
import { itemFrame } from "@/components/items/item-image";
import { ItemTile } from "@/components/items/item-tile";
import type { InventoryRow } from "./types";

/** The item's own tile, large; a bounty head turns in 3D (#52). */
export function InspectPicture({ item }: { item: InventoryRow }) {
	if (item.head) {
		return (
			<div
				className="item-frame mx-auto flex size-56 items-center justify-center p-3"
				{...itemFrame(item.quality)}
			>
				<HeadStage label={headLabel(item.head)} look={item.head} />
			</div>
		);
	}
	return (
		<ItemTile
			className="mx-auto"
			effect
			item={item}
			// The dialog already shows this item in full: no preview card.
			preview={false}
			size={160}
			tooltip={false}
			turning
		/>
	);
}
