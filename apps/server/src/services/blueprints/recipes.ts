// The Blueprints recipes (#1658). THE list: the page draws what is here and a
// craft follows it. The numbers of a kit are in @hype/contracts/weapon-kits. A
// recipe is on the page once the catalog has its result, so it never offers
// something that can not be made yet.
import type { Blueprint, CraftItemDef } from "@hype/contracts/blueprints";
import { WEAPON_KITS, type WeaponKitKind } from "@hype/contracts/weapon-kits";
import { KEPT_WEAPON_ITEM_TYPE } from "@hype/game-contract";

import { type StoreItemLike, toItemDefView } from "../inventory/catalog";
import { storeCatalog } from "../inventory/catalog-cache";

interface Recipe extends Omit<Blueprint, "output"> {
	/** `legacyId` of the one item it makes. */
	makes: number;
}

/** A kit made from any custom weapons; `purpose` ends "Turn 3 spare ... into". */
function kitRecipe(
	kind: WeaponKitKind,
	number: number,
	id: string,
	purpose: string
): Recipe {
	const { craftedFrom, legacyId, type } = WEAPON_KITS[kind];
	return {
		category: "tools",
		dailyLimit: null,
		description: `Turn ${craftedFrom} spare custom weapons into ${purpose}`,
		id,
		inputs: [
			{
				count: craftedFrom,
				id: "weapon",
				match: { type: KEPT_WEAPON_ITEM_TYPE },
			},
		],
		makes: legacyId,
		name: type,
		number,
	};
}

const RECIPES: readonly Recipe[] = [
	kitRecipe("repair", 1, "weapon-repair-kit", "a kit that repairs a worn one."),
	kitRecipe(
		"reinforce",
		2,
		"weapon-reinforcement-kit",
		"a kit that gives one more durability than a new one has."
	),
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
