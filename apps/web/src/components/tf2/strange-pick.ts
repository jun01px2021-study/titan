// A picked weapon in Strange quality (#1911): its Strange Parts, and what it
// counted so far where the page knows that. No React here.

import { strangeRank } from "@hype/contracts/strange";
import {
	DEFAULT_STRANGE_PARTS,
	MAX_STRANGE_PARTS,
	strangePart,
	strangePartsOf,
} from "@hype/contracts/strange-parts";
import type { WeaponCounts } from "@hype/contracts/tf2-creations/active";
import {
	isStrangeWeapon,
	type LoadoutSlot,
} from "@hype/contracts/tf2-creations/loadout-item";
import { gameDefindex } from "@hype/contracts/tf2-items/gold";

import type { StrangeLook } from "@/components/items/preview/tf2-lines";

import { isWeaponSlot, type KitItem, type SlotId } from "./loadout-kit";

/** Whether the item of a slot is a Strange weapon, the kind that counts. */
export const isStrangePick = (
	slot: LoadoutSlot | SlotId,
	{ quality }: Pick<KitItem, "quality">
): boolean => isWeaponSlot(slot) && isStrangeWeapon({ quality, slot });

/**
 * What a Strange weapon counts, or undefined for any other item. `counts` is
 * the player's own; without it, as on someone else's loadout, the parts have
 * no numbers.
 */
export function strangeLook(
	slot: LoadoutSlot | SlotId,
	item: KitItem,
	counts?: WeaponCounts
): StrangeLook | undefined {
	if (!isStrangePick(slot, item)) {
		return;
	}
	const defindex = gameDefindex(item);
	const counted = counts?.weapons.find((row) => row.defindex === defindex);
	return {
		kills: counts && (counted?.kills ?? 0),
		parts: strangePartsOf(item.parts).flatMap((type) => {
			const name = strangePart(type)?.name;
			return name
				? {
						count:
							counts &&
							(counted?.parts.find((part) => part.type === type)?.count ?? 0),
						name,
					}
				: [];
		}),
	};
}

const LEADING_STRANGE = /^Strange /;

/** The name of a Strange weapon with its rank, as in TF2: "Face-Melting
 * Rocket Launcher". Every other name stays as it is. */
export const rankedName = (
	name: string,
	strange: StrangeLook | undefined
): string =>
	strange?.kills === undefined
		? name
		: name.replace(LEADING_STRANGE, `${strangeRank(strange.kills)} `);

const isDefault = (parts: readonly number[]): boolean =>
	parts.length === DEFAULT_STRANGE_PARTS.length &&
	parts.every((type, at) => type === DEFAULT_STRANGE_PARTS[at]);

/** The weapon with another part in one of its places, or with that place
 * empty. The parts it has anyway are not kept. */
export function withPart(
	{ parts, ...bare }: KitItem,
	at: number,
	type: number | undefined
): KitItem {
	const next = [...strangePartsOf(parts)];
	next.splice(at, 1, ...(type === undefined ? [] : [type]));
	const kept = [...new Set(next)].slice(0, MAX_STRANGE_PARTS);
	return isDefault(kept) ? bare : { ...bare, parts: kept };
}
