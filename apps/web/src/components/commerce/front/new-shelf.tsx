"use client";

import type { ShopFront } from "@hype/contracts/shop-front";
import { cn } from "@hype/ui/lib/utils";

import {
	FOUR_OR_SIX,
	onFourOrSix,
	SHELF_TILE,
	Shelf,
} from "@/components/site/shelf";
import { newFirst } from "@/hooks/use-news";

import { FrontTile } from "./front-tile";

/** The newest items. */
export function NewShelf({
	items,
	newIds,
	onInspect,
}: {
	items: ShopFront["newItems"];
	/** Items that came since the player's last visit (#1559): marked, and first. */
	newIds: ReadonlySet<string>;
	onInspect: (itemId: string) => void;
}) {
	return (
		<Shelf
			columns={FOUR_OR_SIX}
			id="shop-new"
			link={{ href: "/shop?category=Any&order=3", label: "See all new" }}
			title="New"
		>
			{newFirst(items, (item) => newIds.has(item.id)).map((item, index) => (
				<FrontTile
					className={cn(SHELF_TILE, onFourOrSix(index))}
					creator={item.creator}
					isNew={newIds.has(item.id)}
					item={item}
					key={item.id}
					onInspect={onInspect}
				/>
			))}
		</Shelf>
	);
}
