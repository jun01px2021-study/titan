// The Blueprints recipes (#1658). THE list: the page draws what is here and a
// craft follows it. The numbers of a kit are in @hype/contracts/weapon-kits. A
// recipe is on the page once the catalog has its result, so it never offers
// something that can not be made yet.
import type { Blueprint, CraftItemDef } from "@hype/contracts/blueprints";
import { WEAPON_KITS } from "@hype/contracts/weapon-kits";
import { KEPT_WEAPON_ITEM_TYPE } from "@hype/game-contract";

import { type StoreItemLike, toItemDefView } from "../inventory/catalog";
import { storeCatalog } from "../inventory/catalog-cache";

interface Recipe extends Omit<Blueprint, "output"> {
	/** `legacyId` of the one item it makes. */
	makes: number;
}

const { repair } = WEAPON_KITS;

const RECIPES: readonly Recipe[] = [
	{
		category: "tools",
		dailyLimit: null,
		description: `Turn ${repair.craftedFrom} spare custom weapons into a kit that repairs a worn one.`,
		id: "weapon-repair-kit",
		inputs: [
			{
				count: repair.craftedFrom,
				id: "weapon",
				match: { type: KEPT_WEAPON_ITEM_TYPE },
			},
		],
		makes: repair.legacyId,
		name: repair.type,
		number: 1,
	},
];

/** As much of an item definition as crafting shows. */
export function craftItemDef(item: StoreItemLike): CraftItemDef {
	const { description, image, itemId, name, quality, type } =
		toItemDefView(item);
	return { description, image, itemId, name, quality, type };
}

/** Every recipe that can be crafted now. */
export async function listBlueprints(): Promise<Blueprint[]> {
	const byLegacyId = new Map(
		[...(await storeCatalog()).values()].map((item) => [item.legacyId, item])
	);
	return RECIPES.flatMap(({ makes, ...recipe }) => {
		const item = byLegacyId.get(makes);
		return item
			? [
					{
						...recipe,
						output: {
							item: craftItemDef(item),
							kind: "fixed" as const,
							quantity: 1,
						},
					},
				]
			: [];
	});
}

/** The name of a recipe, for a craft made with it. */
export const recipeName = (id: string): string | undefined =>
	RECIPES.find((recipe) => recipe.id === id)?.name;
