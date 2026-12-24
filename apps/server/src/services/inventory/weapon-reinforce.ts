// The Weapon Reinforcement Kit (#1844): spent on one custom weapon at full
// durability or more to put half of it on top, up to 200%. It never fails. A worn
// weapon is repaired first (./weapon-repair.ts), and a kit that would go over the
// limit is refused, not spent. The numbers are in @hype/contracts/weapon-kits.
import {
	DURABILITY_LIMIT_PERCENT,
	reinforcedDurability,
} from "@hype/contracts/weapon-kits";
import type { WeaponWear } from "@hype/contracts/weapon-wear";
import { withTransaction } from "@hype/db/lib/tx";

import { InventoryError } from "./errors";
import type { UseToolInput } from "./tool-items";
import { spendWeaponKit, type WeaponKitUse } from "./weapon-kit-use";

export interface ReinforceResult extends WeaponKitUse {
	/** The line for the toast. */
	message: string;
}

/** The weapon's durability after the kit, or the reason it is refused. */
function reinforced({ left, max }: WeaponWear): number {
	const after = reinforcedDurability(left, max);
	if (after !== null) {
		return after;
	}
	throw left < max
		? new InventoryError(
				409,
				"WEAPON_WORN",
				"This weapon is worn. Repair it to 100% first, then reinforce it."
			)
		: new InventoryError(
				409,
				"DURABILITY_LIMIT",
				`A weapon can have ${DURABILITY_LIMIT_PERCENT}% durability at most, and this kit would go over it.`
			);
}

/**
 * Spend one of the owner's Weapon Reinforcement Kits (`toolId`) on one of their
 * custom weapons (`itemId`).
 */
export function reinforceWeapon(ids: UseToolInput): Promise<ReinforceResult> {
	return withTransaction(async (session) => {
		const use = await spendWeaponKit(session, "reinforce", ids, ({ wear }) =>
			reinforced(wear)
		);
		const message = `Reinforced. Your weapon is at ${use.after.percent}% now.`;
		return { ...use, message };
	});
}
