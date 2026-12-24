// The Blueprints recipes (#1658). THE list is BLUEPRINT_ITEMS in
// @hype/contracts/blueprint-items, then the trade-ups (./trade-up.ts, #342): the
// page draws what is there and a craft follows it. Each blueprint takes its blueprint, an item, and custom weapons
// (#1895). A recipe is on the page once the catalog has its blueprint and its
// result, so it never offers something that can not be made yet.
import {
	BLUEPRINT_ITEMS,
	type BlueprintItemDef,
} from "@hype/contracts/blueprint-items";
import type { Blueprint } from "@hype/contracts/blueprints";
import { TRADE_UP_STEPS, tradeUpName } from "@hype/contracts/item-upgrades";
import { WEAPON_KITS, type WeaponKitKind } from "@hype/contracts/weapon-kits";
import { KEPT_WEAPON_ITEM_TYPE } from "@hype/game-contract";

import type { StoreItemLike } from "../inventory/catalog";
import { storeCatalog } from "../inventory/catalog-cache";
import { craftItemDef } from "./item-def";
import { tradeUps } from "./trade-up";

/** What one kit does. */
const KIT_DOES: Readonly<Record<WeaponKitKind, string>> = {
	reinforce: "gives a weapon more durability than a new one has",
	repair: "repairs a worn weapon",
};

const describe = ({ kit, kits, weapons }: BlueprintItemDef): string =>
	kits === 1
		? `Turn ${weapons} spare custom weapons into a kit that ${KIT_DOES[kit]}.`
		: `Turn ${weapons} spare custom weapons into ${kits} kits for the price of two. Each one ${KIT_DOES[kit]}.`;

function recipeOf(
	def: BlueprintItemDef,
	number: number,
	items: { blueprint: StoreItemLike; kit: StoreItemLike }
): Blueprint {
	const blueprint = craftItemDef(items.blueprint);
	return {
		category: "tools",
		dailyLimit: null,
		description: describe(def),
		id: def.id,
		inputs: [
			{
				count: 1,
				id: "blueprint",
				item: blueprint,
				match: { itemId: blueprint.itemId },
			},
			{
				count: def.weapons,
				id: "weapon",
				match: { type: KEPT_WEAPON_ITEM_TYPE },
			},
		],
		name: def.recipe,
		number,
		output: {
			item: craftItemDef(items.kit),
			kind: "fixed",
			quantity: def.kits,
		},
	};
}

/** Every recipe that can be crafted now. */
export async function listBlueprints(): Promise<Blueprint[]> {
	const byLegacyId = new Map(
		[...(await storeCatalog()).values()].map((item) => [item.legacyId, item])
	);
	const kits = BLUEPRINT_ITEMS.flatMap((def, at) => {
		const blueprint = byLegacyId.get(def.legacyId);
		const kit = byLegacyId.get(WEAPON_KITS[def.kit].legacyId);
		return blueprint && kit ? [recipeOf(def, at + 1, { blueprint, kit })] : [];
	});
	return [
		...kits,
		...(await tradeUps()).map((recipe, at) => ({
			...recipe,
			number: BLUEPRINT_ITEMS.length + at + 1,
		})),
	];
}

/** The name of a recipe, for a craft made with it. */
export function recipeName(id: string): string | undefined {
	const step = TRADE_UP_STEPS.find((tradeUp) => tradeUp.id === id);
	return step
		? tradeUpName(step)
		: BLUEPRINT_ITEMS.find((item) => item.id === id)?.recipe;
}
