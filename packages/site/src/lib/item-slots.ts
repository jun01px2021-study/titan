/**
 * The website's item card, tile and item picker, for the shared composers,
 * post text (#1429) and the items of a feed post (#840). They need the site's
 * item pictures and catalog, which Titan Desktop does not have: without them
 * an item in a text is a plain link card, a post's items are plain pictures,
 * and the composers have no item tool.
 */

import type { BountyHead } from "@hype/contracts/bounty-head";
import type { ItemTarget } from "@hype/contracts/item-mentions";
import type { UnusualEffectView } from "@hype/contracts/unusual-effects";
import type { WeaponWear } from "@hype/contracts/weapon-wear";
import type { ComponentType } from "react";

/** An item in a text, as the server read it with the page. */
export interface ItemCardProps {
	/** `name` with its colour codes, when it has any (#1534). */
	colouredName?: string;
	/** How many of it, when a post is about several (#840). */
	count?: number;
	/** Its colour or text, for the items drawn from it (a name tag); or "". */
	fn: string;
	/** Whose head a Bounty Head copy is (#52): drawn as its picture. */
	head?: BountyHead;
	/** The page it opens: a copy, a shop, the market or the catalog. */
	href: string;
	/** The item's definition; empty when the text may not say (a present). */
	id: string;
	image: string;
	name: string;
	quality: string;
	/** The copy, when it is about one that anybody may see (#1708). */
	serial?: number;
	type: string;
	/** The effect of an Unusual title (#1449). */
	unusual?: UnusualEffectView;
	/** Durability left of a weapon kept in MvM (#1599). */
	wear?: WeaponWear;
}

/** The tile fills its box; `size` is about how wide that is, in CSS pixels. */
export interface ItemTileProps extends ItemCardProps {
	size: number;
}

export interface PickedItem {
	name: string;
	target: ItemTarget;
}

export interface TextItemPickerProps {
	onOpenChange: (open: boolean) => void;
	onPick: (item: PickedItem) => void;
	open: boolean;
}

export interface ItemSlots {
	Card: ComponentType<ItemCardProps>;
	Picker: ComponentType<TextItemPickerProps>;
	/** The item's picture in the item frame, for a link around it. */
	Tile: ComponentType<ItemTileProps>;
}

let current: ItemSlots | null = null;

export const itemSlots = (): ItemSlots | null => current;

/** Once, before the first page renders. */
export function setItemSlots(next: ItemSlots) {
	current = next;
}
