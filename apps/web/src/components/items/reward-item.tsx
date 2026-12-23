"use client";

import { plainText, shownName } from "@hype/contracts/colour-codes";
import { cn } from "@hype/ui/lib/utils";

import { ColouredText } from "@/components/name-tags/coloured-text";

import { ItemThumb } from "./item-thumb";
import { ItemHover } from "./preview/item-hover";
import type { ShownItem } from "./preview/preview-data";
import { tagColours } from "./preview/tag-colours";

/**
 * One reward item in words: its small picture and its name, both opening the
 * item's preview card. The one reward chip of the site (#1621): contracts,
 * player contracts and the contracts hub put it in their own list item. A
 * reward without words beside it is a RewardTile (challenges/reward-tile.tsx).
 */
export function RewardItem({
	className,
	item,
	label,
	size = 20,
	wrap = false,
}: {
	className?: string;
	item: ShownItem;
	/** What it says when that is not just the name ("2 × Rare Key"). */
	label?: string;
	/** The picture's side in CSS pixels. */
	size?: number;
	/** A long name takes a second line instead of being cut. */
	wrap?: boolean;
}) {
	const text = label ?? shownName(item);
	return (
		<ItemHover
			item={item}
			label={plainText(text)}
			render={
				<span
					className={cn("inline-flex min-w-0 items-center gap-1.5", className)}
				>
					{/* A tag, a title or a song is drawn from its name. */}
					<span aria-hidden="true" className="contents">
						<ItemThumb
							alt={plainText(item.name)}
							color={tagColours(item)}
							image={item.image}
							preview={false}
							quality={item.quality}
							size={size}
						/>
					</span>
					<span className={cn("min-w-0", wrap ? "break-words" : "truncate")}>
						<ColouredText text={text} />
					</span>
				</span>
			}
		/>
	);
}
