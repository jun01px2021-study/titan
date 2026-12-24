// Which item cards have a robot (#1987): an Exotic kept weapon turns its holder
// into the robot it came from. The room for the figure is known from the item
// alone, before its details are asked for, so the card never grows. Which robot
// it is comes with the details.
import type { ItemWeapon, WeaponBody } from "@hype/contracts/item-details";
import { normalizeQuality } from "@hype/contracts/items";
import {
	type WeaponClass,
	weaponClassOf,
} from "@hype/contracts/weapon-loadout";

import type { PreviewItem } from "./preview-data";

/** Whether the card keeps room for a robot. Base and Mythic never do. */
export const hasRobotStage = (
	item: Pick<PreviewItem, "quality" | "serial" | "tf2" | "type">
): boolean =>
	item.type === "Custom Weapon" &&
	!item.tf2 &&
	typeof item.serial === "number" &&
	item.serial > 0 &&
	normalizeQuality(item.quality) === "Exotic";

/** The robot a weapon turns its holder into, and the weapon in its hands. */
export interface CardRobot {
	body: WeaponBody;
	cls: WeaponClass;
	defindex: number;
	slot: number;
}

/**
 * The robot of a copy's weapon. Null while its details are asked for, and for
 * an Exotic that came from no robot or without the weapon it is drawn with.
 */
export function cardRobotOf(
	weapon: ItemWeapon | null | undefined
): CardRobot | null {
	const cls = weapon ? weaponClassOf(weapon.classType) : undefined;
	if (!(weapon?.body && cls) || weapon.defindex === null) {
		return null;
	}
	const { body, defindex, slot } = weapon;
	return { body, cls, defindex, slot };
}
