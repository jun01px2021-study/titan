import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import {
	itemCardWords,
	itemKind,
	itemLabel,
} from "@/components/items/item-words";
import { PlainTile } from "@/components/items/plain-tile";
import type { ItemCardProps } from "@/lib/item-slots";

/** The side of the picture in the card (mention.css), in CSS pixels. */
export const TEXT_CARD_PICTURE = 36;

/**
 * An item in a post, comment, reply or forum text (#1429): its picture in the
 * item frame, its name as this copy shows it, its quality, level and kind. It
 * opens the item's own page. The site gives its own `picture`; without one
 * (Titan Desktop) it is the plain tile.
 */
export function TextCard({
	item,
	picture,
}: {
	item: ItemCardProps;
	picture?: ReactNode;
}) {
	const kind = itemKind(item);
	return (
		<Link
			aria-label={itemCardWords(item)}
			className="item-card"
			href={item.href as Route}
		>
			{picture ?? (
				<span className="shrink-0" style={{ width: TEXT_CARD_PICTURE }}>
					<PlainTile item={item} size={TEXT_CARD_PICTURE} />
				</span>
			)}
			<span className="item-card-text">
				<span className="item-card-name">{itemLabel(item)}</span>
				{kind ? <span className="item-card-kind">{kind}</span> : null}
			</span>
		</Link>
	);
}
