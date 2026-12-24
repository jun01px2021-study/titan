"use client";

import type { InventoryRow } from "@hype/contracts/inventory";
import { ArrowRightIcon } from "lucide-react";

import { ItemTile } from "@/components/items/item-tile";
import { SpritePreview } from "@/components/items/preview/sprite-preview";
import { itemImageUrl } from "@/lib/items";

import { inColour, shownWords } from "./paint-look";

/** The copy in one colour: its picture, and a trail as it runs behind you. */
function Side({
	caption,
	row,
	spec,
}: {
	caption: string;
	row: InventoryRow;
	spec: string;
}) {
	return (
		<div className="grid min-w-0 justify-items-center gap-1.5">
			<span className="text-muted-foreground text-xs">{caption}</span>
			<ItemTile
				item={inColour(row, spec)}
				preview={false}
				size={80}
				tooltip={false}
			/>
			{row.type === "Trail" ? (
				<SpritePreview
					compact
					kind="trail"
					name={shownWords(row.name)}
					paint={spec}
					sprite={itemImageUrl(row.image)}
				/>
			) : null}
		</div>
	);
}

/**
 * The live preview of a paint on a trail or backbling (#309): the copy as it
 * is now beside the painted one, tinted as the game tints it.
 */
export function PaintTintPreview({
	row,
	spec,
}: {
	row: InventoryRow;
	/** The paint it gets. */
	spec: string;
}) {
	return (
		<div className="grid gap-2 rounded-lg bg-tint p-3">
			<div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
				<Side caption="Now" row={row} spec={row.paint?.spec ?? ""} />
				<ArrowRightIcon aria-hidden className="size-4 text-muted-foreground" />
				<Side caption="Painted" row={row} spec={spec} />
			</div>
			<p className="text-muted-foreground text-xs">
				{row.type === "Trail"
					? "The paint mixes with the trail's own colours. A trail glows, so a dark paint hardly shows."
					: "The paint mixes with the model's own colours, so a light model shows it best."}
			</p>
		</div>
	);
}
