// The player of the loadout page as the 3D stage draws them (#1642): the TF2
// items they picked (#1726), their own TF2 items in the slots left empty, and
// the weapon of the chosen slot in their hands, their Backbling on their back.

import type { WeaponBody } from "@hype/contracts/item-details";
import type { EquippedItem } from "@hype/contracts/tf2-steam";
import {
	LOADOUT_WEAPON_SLOTS,
	type WeaponClassId,
} from "@hype/contracts/weapon-loadout";
import {
	type BackItem,
	type ClassCatalog,
	catalogItem,
	type ItemPick,
	type MercSpec,
	outfitFor,
	ownOutfitOf,
	type TeamId,
} from "@hype/tf-stage";

import { loadoutOf } from "@/components/tf2/equipped-loadout";
import {
	COSMETIC_SLOTS,
	clash,
	drawnEffectSlot,
	isWeaponSlot,
	type Kit,
	type KitItem,
} from "@/components/tf2/loadout-kit";

import { positionOf } from "./own-tf2-weapons";

/** The Spy's own Sapper: the item data names no stock weapon for that slot. */
const SAPPER = 735;

export interface MercWeapons {
	/** The Backbling (#332) on their back; a robot wears none. */
	back?: BackItem;
	/** The robot's body the weapon in their hands gives them, an Exotic's. */
	body?: WeaponBody | null;
	cls: WeaponClassId;
	/** What the class has equipped in TF2; empty when it is not known. */
	items: readonly EquippedItem[];
	/** The kept weapon of a weapon slot, by TF2 item definition. */
	kept: Readonly<Partial<Record<number, number>>>;
	/** The TF2 items picked for the class; none when left out. */
	kit?: Kit;
	/** The weapon slot in their hands. */
	slot: number;
	/** The team they are drawn on; RED when left out. */
	team?: TeamId;
}

/** A weapon the class has in that slot and that has a 3D model. */
function draws(
	catalog: ClassCatalog,
	pick: ItemPick,
	position: string
): boolean {
	const entry = catalogItem(catalog, pick.defindex);
	return entry !== undefined && entry.s === position && !entry.nm;
}

/**
 * Whether a kept weapon can be drawn. `weaponMercSpec` puts the stock weapon
 * in their hands for one that can't.
 */
export const hasWeaponModel = (
	catalog: ClassCatalog,
	cls: WeaponClassId,
	slot: number,
	defindex: number
): boolean => draws(catalog, { defindex }, positionOf(cls, slot));

/** The part of a pick that the stage draws, so that another spell or
 * quality does not build the player again. */
const drawn = ({
	australium,
	defindex,
	festive,
	killstreaker,
	paint,
	sheen,
	skin,
	style,
	wear,
}: ItemPick | KitItem): ItemPick => ({
	defindex,
	...(australium ? { australium } : {}),
	...(festive ? { festive } : {}),
	...(killstreaker === undefined ? {} : { killstreaker }),
	...(paint === undefined ? {} : { paint }),
	...(sheen === undefined ? {} : { sheen }),
	...(skin === undefined ? {} : { skin }),
	...(style === undefined ? {} : { style }),
	...(wear === undefined ? {} : { wear }),
});

/** The kept, picked or own weapon of one slot, in the order the game takes
 * them; none stands for the class's stock. */
function weaponPick(
	catalog: ClassCatalog,
	{ cls, items, kept, kit = {} }: MercWeapons,
	slot: number
): ItemPick[] {
	const position = positionOf(cls, slot);
	const keptIndex = kept[slot];
	const free =
		(isWeaponSlot(position) ? kit[position] : undefined) ??
		items.find((item) => item.position === position);
	let pick: ItemPick | undefined;
	if (keptIndex !== undefined) {
		pick = { defindex: keptIndex };
	} else if (free) {
		pick = drawn(free);
	}
	if (pick && draws(catalog, pick, position)) {
		return [pick];
	}
	return position === "building" ? [{ defindex: SAPPER }] : [];
}

const cosmeticPicks = (kit: Kit): KitItem[] =>
	COSMETIC_SLOTS.flatMap((slot) => kit[slot] ?? []);

/**
 * The player's own cosmetics that stay on next to the picked ones: those for
 * another part of the body, as far as there are slots. None is known to stay
 * while the item list (`catalog`) loads.
 */
export function ownCosmetics(
	catalog: ClassCatalog | null,
	items: readonly EquippedItem[],
	kit: Kit = {}
): EquippedItem[] {
	const own = items.filter(({ slot }) => slot === "cosmetic");
	const picks = cosmeticPicks(kit);
	if (picks.length === 0) {
		return own;
	}
	if (!catalog) {
		return [];
	}
	const worn = picks.map(({ defindex }) => catalogItem(catalog, defindex));
	return own
		.filter(({ defindex }) => {
			const entry = catalogItem(catalog, defindex);
			return entry && worn.every((other) => other && !clash(entry, other));
		})
		.slice(0, COSMETIC_SLOTS.length - picks.length);
}

/**
 * The player with the chosen slot's weapon in their hands, in its own stand
 * pose. A weapon without a 3D model gives the class's stock weapon, and a
 * weapon that is worn (boots, a shield) leaves the next one in their hands,
 * as TF2 does: never empty hands. An Exotic makes them its robot, which wears
 * no cosmetics (#1847).
 */
export function weaponMercSpec(
	catalog: ClassCatalog,
	weapons: MercWeapons
): MercSpec {
	const { back, body, items, team = "red" } = weapons;
	// A robot wears no hats, neither the player's own nor the picked ones.
	const kit = body ? {} : (weapons.kit ?? {});
	const own = body
		? null
		: ownOutfitOf(loadoutOf(ownCosmetics(catalog, items, kit)), team);
	const effectSlot = drawnEffectSlot(kit);
	const effect = effectSlot ? kit[effectSlot]?.unusual : own?.effect;
	const picks = LOADOUT_WEAPON_SLOTS.flatMap(({ slot }) =>
		weaponPick(catalog, weapons, slot)
	);
	const outfit = outfitFor(
		catalog,
		[...picks, ...cosmeticPicks(kit).map(drawn), ...(own?.cosmetics ?? [])],
		positionOf(weapons.cls, weapons.slot)
	);
	return {
		...(back && !body ? { back } : {}),
		cls: weapons.cls,
		items: outfit.items,
		pose: outfit.pose ?? "idle",
		...(body ? { robot: body } : {}),
		team,
		...(effect === undefined ? {} : { unusual: effect }),
	};
}
