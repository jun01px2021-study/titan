"use client";

// The tool items in the inspect view: a Paint Can (#1357), a Title Resizer
// (#1676), a Naming or Description Tag, a Strange tool (#1358) or a Weapon
// Repair Kit (#1658) with its Use button, and what they did to the copy shown.
import type { InventoryRow } from "@hype/contracts/inventory";
import { itemTagKind } from "@hype/contracts/item-tags";
import { strangeToolKind } from "@hype/contracts/strange-tools";
import { isTitleResizer } from "@hype/contracts/title-size";
import { weaponKitKind } from "@hype/contracts/weapon-kits";

import { ItemTagPanel } from "@/components/item-tags/item-tag-panel";
import { isPaintCanType } from "@/components/paint/paint-look";
import { PaintPanel } from "@/components/paint/paint-panel";
import { StrangePanel } from "@/components/strange/strange-panel";
import { TitleSizePanel } from "@/components/title-size/title-size-panel";
import { WeaponRepairPanel } from "@/components/weapon-repair/weapon-repair-panel";

/** Is this item used from its own card, not with the window's main button? */
export const isToolItem = (item: InventoryRow): boolean =>
	isPaintCanType(item.type) ||
	isTitleResizer(item) ||
	itemTagKind(item.type) !== null ||
	strangeToolKind(item.type) !== null ||
	weaponKitKind(item.type) !== null;

/** The cards of the tools; a wrapped present has none. */
export function ToolPanels(props: {
	item: InventoryRow;
	onDone: () => void;
	owned: boolean;
}) {
	return props.item.wrap ? null : (
		<>
			<ItemTagPanel {...props} />
			<StrangePanel {...props} />
			<PaintPanel {...props} />
			<TitleSizePanel {...props} />
			<WeaponRepairPanel {...props} />
		</>
	);
}
