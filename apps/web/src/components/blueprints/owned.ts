// Which recipes the player has a blueprint for (no JSX). A blueprint is an item
// that a craft uses up (#1895), so it is the exact item one row asks for.
import { BLUEPRINT_ITEM_TYPE } from "@hype/contracts/blueprint-items";
import type {
	Blueprint,
	CraftItemDef,
	OwnedItem,
} from "@hype/contracts/blueprints";

/** The blueprint a recipe uses up, or undefined when it takes none. */
export const blueprintItemOf = ({
	inputs,
}: Pick<Blueprint, "inputs">): CraftItemDef | undefined =>
	inputs.find(({ item }) => item?.type === BLUEPRINT_ITEM_TYPE)?.item;

/** How many of its blueprint the player has, locked ones too; null: takes none. */
export function ownedBlueprints(
	blueprint: Pick<Blueprint, "inputs">,
	inventory: readonly OwnedItem[]
): number | null {
	const item = blueprintItemOf(blueprint);
	return item
		? inventory.filter(({ itemId }) => itemId === item.itemId).length
		: null;
}

/** The recipes the player has a blueprint for first, else the list's order. */
export function ownedFirst<T extends Pick<Blueprint, "inputs">>(
	blueprints: readonly T[],
	inventory: readonly OwnedItem[]
): T[] {
	const missing = (blueprint: T) =>
		Number(ownedBlueprints(blueprint, inventory) === 0);
	return blueprints.toSorted((a, b) => missing(a) - missing(b));
}
