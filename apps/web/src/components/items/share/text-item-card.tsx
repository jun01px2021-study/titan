"use client";

import { TEXT_CARD_PICTURE, TextCard } from "@/components/items/text-card";
import type { ItemCardProps } from "@/lib/item-slots";

import { ItemTile } from "../item-tile";

/**
 * An item in a post, comment, reply or forum text (#1429) with the site's own
 * tile: pointing at the picture shows the item's preview. An item without a
 * picture of its own (a name tag, a title) is drawn from its name and colour,
 * as everywhere else.
 */
export function TextItemCard(item: ItemCardProps) {
	return (
		<TextCard
			item={item}
			picture={
				<ItemTile
					item={{ ...item, function: item.fn }}
					preview={Boolean(item.id)}
					size={TEXT_CARD_PICTURE}
					tooltip={false}
				/>
			}
		/>
	);
}
