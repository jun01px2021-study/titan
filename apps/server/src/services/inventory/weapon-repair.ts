// The Weapon Repair Kit (#1658): spent on one worn custom weapon to give it
// durability back. The numbers and chances are in @hype/contracts/weapon-kits;
// the server rolls, in the transaction that spends the kit (./weapon-kit-use.ts),
// so a kit is never spent without its roll or the other way round. A failed
// repair spends the kit and leaves the weapon as it was: a kit never damages or
// breaks one.
import {
	type RepairOutcome,
	repairChances,
	repairedDurability,
} from "@hype/contracts/weapon-kits";
import type { WeaponRepair } from "@hype/contracts/weapon-wear";
import { pickWeighted } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";

import { InventoryError } from "./errors";
import type { UseToolInput } from "./tool-items";
import { spendWeaponKit, type WeaponKitUse } from "./weapon-kit-use";

export interface RepairResult extends WeaponKitUse, WeaponRepair {
	/** The line for the toast. */
	message: string;
}

const MESSAGES: Record<RepairOutcome, (percent: number) => string> = {
	failed: () => "The repair failed. Your weapon is as it was.",
	masterwork: () => "Masterwork! Your weapon is repaired to 100%.",
	poor: (percent) => `Poor repair. Your weapon is at ${percent}% now.`,
	success: (percent) => `Repaired. Your weapon is at ${percent}% now.`,
};

/**
 * Spend one of the owner's Weapon Repair Kits (`toolId`) on one of their worn
 * custom weapons (`itemId`). `rand` picks the outcome in tests: 0 up to 1.
 */
export function repairWeapon(
	ids: UseToolInput,
	rand?: number
): Promise<RepairResult> {
	return withTransaction(async (session) => {
		let outcome: RepairOutcome = "failed";
		const use = await spendWeaponKit(
			session,
			"repair",
			ids,
			({ rarity, wear }) => {
				if (wear.left >= wear.max) {
					throw new InventoryError(
						409,
						"FULL_DURABILITY",
						"This weapon is at full durability already."
					);
				}
				({ outcome } = pickWeighted(
					repairChances(rarity),
					({ chance }) => chance,
					rand
				));
				return repairedDurability(wear.left, wear.max, outcome);
			}
		);
		return { ...use, message: MESSAGES[outcome](use.after.percent), outcome };
	});
}
