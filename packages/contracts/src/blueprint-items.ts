// Blueprint items (#1895): a blueprint drops like TF2's fabricators, can be sold,
// traded and given, and one craft uses it up with the parts.
//
// THE one list: how rare each one is, what it makes, what it takes and how often
// it drops. The recipes, the drops, the page and the texts read this. A new
// recipe is one line here plus its item in apps/server weapon-kit-items.ts.
// Pure data and functions, no zod: item tiles and the page import it.
import { WEAPON_KITS, type WeaponKitKind } from "./weapon-kits";

/** `StoreItem.type` of every blueprint. */
export const BLUEPRINT_ITEM_TYPE = "Blueprint";

export interface BlueprintItemDef {
	/** The recipe it is for, also the last part of its page's address. */
	id: string;
	/** The kit it makes. */
	kit: WeaponKitKind;
	/** How many kits one craft makes. */
	kits: number;
	/** `legacyId` of the item. */
	legacyId: number;
	/** The name of the item. */
	name: string;
	/** Its picture in art/items, without the ending. */
	picture: string;
	/** The rarity of the item. */
	quality: "Common" | "Epic" | "Rare" | "Uncommon";
	/** The name of the recipe. */
	recipe: string;
	/** How many custom weapons one craft takes. */
	weapons: number;
	/** How often it is the one that drops, against the others. */
	weight: number;
}

const { reinforce, repair } = WEAPON_KITS;

/** In the order of the page. */
export const BLUEPRINT_ITEMS: readonly BlueprintItemDef[] = [
	{
		id: "weapon-repair-kit",
		kit: "repair",
		kits: 1,
		legacyId: 6100,
		name: "Weapon Repair Kit Blueprint",
		picture: "weapon-repair-kit-blueprint",
		quality: "Common",
		recipe: repair.type,
		weapons: repair.craftedFrom,
		weight: 50,
	},
	{
		id: "weapon-reinforcement-kit",
		kit: "reinforce",
		kits: 1,
		legacyId: 6101,
		name: "Weapon Reinforcement Kit Blueprint",
		picture: "weapon-reinforcement-kit-blueprint",
		quality: "Uncommon",
		recipe: reinforce.type,
		weapons: reinforce.craftedFrom,
		weight: 30,
	},
	// In bulk: three kits for the weapons of two.
	{
		id: "weapon-repair-kit-bulk",
		kit: "repair",
		kits: 3,
		legacyId: 6102,
		name: "Bulk Weapon Repair Kit Blueprint",
		picture: "weapon-repair-kit-blueprint-bulk",
		quality: "Rare",
		recipe: `Bulk ${repair.type}`,
		weapons: repair.craftedFrom * 2,
		weight: 14,
	},
	{
		id: "weapon-reinforcement-kit-bulk",
		kit: "reinforce",
		kits: 3,
		legacyId: 6103,
		name: "Bulk Weapon Reinforcement Kit Blueprint",
		picture: "weapon-reinforcement-kit-blueprint-bulk",
		quality: "Epic",
		recipe: `Bulk ${reinforce.type}`,
		weapons: reinforce.craftedFrom * 2,
		weight: 6,
	},
];

/**
 * How often a blueprint drops: one time in this many. A roll of its own, on top
 * of everything that dropped before: `timer` for every 20 minutes of play on a
 * Titan server, `mission` for each player a finished MvM mission pays a bonus.
 */
export const BLUEPRINT_DROPS = {
	mission: 4,
	timer: { weekday: 12, weekend: 8 },
} as const;

/** The blueprint every player with a custom weapon got when they became items. */
export const STARTER_BLUEPRINT = "weapon-repair-kit";

/** Where a blueprint drops, after "It drops". */
export const BLUEPRINT_SOURCE =
	"while you play on Titan servers and from finished MvM missions";

/** The blueprint with this `legacyId`, or undefined when it is none. */
export const blueprintOfItem = (
	legacyId: number | null | undefined
): BlueprintItemDef | undefined =>
	BLUEPRINT_ITEMS.find((item) => item.legacyId === legacyId);

/** "3 Weapon Repair Kits", "a Weapon Repair Kit". */
export const blueprintMakes = ({ kit, kits }: BlueprintItemDef): string => {
	const { type } = WEAPON_KITS[kit];
	return kits === 1 ? `a ${type}` : `${kits} ${type}s`;
};
