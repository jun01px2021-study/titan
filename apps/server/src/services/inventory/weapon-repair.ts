// The Weapon Repair Kit (#1658): spent on one worn custom weapon to give it
// durability back. The numbers and chances are in @hype/contracts/weapon-kits;
// the server rolls, in the transaction that spends the kit, so a kit is never
// spent without its roll or the other way round. A failed repair spends the kit
// and leaves the weapon as it was: a kit never damages or breaks one.
//
// A repair counts up `weapon.repairs`. The game sends that number back with the
// wear it reports, so a report from before the repair changes nothing
// (services/game/items/weapon-wear.ts), and the game server that has the weapon
// in use reads the new number at once (the `loadout` section).
import {
	type RepairOutcome,
	repairChances,
	repairedDurability,
	type WeaponRepair,
	weaponKitKind,
} from "@hype/contracts/weapon-kits";
import { weaponWear } from "@hype/contracts/weapon-wear";
import type { mongoose } from "@hype/db";
import { pickWeighted } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";

import { latestHold } from "../market/item-hold";
import { assertNotBroken } from "./broken";
import { InventoryError } from "./errors";
import { repairCopy } from "./item-gateway-wear";
import { consume, loadOwned } from "./items";
import type { UseToolInput } from "./tool-items";
import { weaponRarity } from "./weapon-rarity";
import { assertNotWrapped } from "./wrapped";

export interface RepairResult extends WeaponRepair {
	/** The weapon's `_id`. */
	itemId: string;
	/** The line for the toast. */
	message: string;
}

const notRepairable = () =>
	new InventoryError(
		409,
		"NOT_REPAIRABLE",
		"A Weapon Repair Kit works on custom weapons that wear down, and on nothing else."
	);

const MESSAGES: Record<RepairOutcome, (percent: number) => string> = {
	failed: () => "The repair failed. Your weapon is as it was.",
	masterwork: () => "Masterwork! Your weapon is repaired to 100%.",
	poor: (percent) => `Poor repair. Your weapon is at ${percent}% now.`,
	success: (percent) => `Repaired. Your weapon is at ${percent}% now.`,
};

type OwnedRow = Awaited<ReturnType<typeof loadOwned>>["row"];

/** The weapon of the copy and its wear, when a kit can do something for it. */
function repairable(row: OwnedRow) {
	const { weapon } = row;
	const wear = weapon ? weaponWear(weapon) : null;
	if (!(weapon && wear)) {
		throw notRepairable();
	}
	assertNotBroken(row, "repaired");
	assertNotWrapped(row, "repaired");
	if (wear.left >= wear.max) {
		throw new InventoryError(
			409,
			"FULL_DURABILITY",
			"This weapon is at full durability already."
		);
	}
	return { weapon, wear };
}

async function repairIn(
	session: mongoose.ClientSession,
	{ itemId, steamId, toolId, userId }: UseToolInput,
	rand?: number
): Promise<RepairResult> {
	const owner = { steamId: steamId ?? "", userId };
	const { row } = await loadOwned(owner, itemId, session);
	const { weapon, wear } = repairable(row);
	const kit = await loadOwned(owner, toolId, session);
	if (weaponKitKind(kit.item.type) !== "repair") {
		throw new InventoryError(
			400,
			"NOT_A_WEAPON_KIT",
			"This item is not a Weapon Repair Kit."
		);
	}
	assertNotWrapped(kit.row, "used");
	const { outcome } = pickWeighted(
		repairChances(weaponRarity(weapon)),
		({ chance }) => chance,
		rand
	);
	const spent = await consume(owner, kit.row._id, session, {
		event: "used",
		ref: { id: row._id, type: "InventoryItem" },
		via: "applied",
	});
	const left = repairedDurability(wear.left, wear.max, outcome);
	const after = weaponWear({ ...weapon, durability: left }) ?? wear;
	if (outcome !== "failed") {
		const done = await repairCopy(
			{ _id: row._id, repairs: weapon.repairs ?? 0 },
			userId,
			left,
			session,
			latestHold([spent])
		);
		if (!done) {
			throw new InventoryError(
				409,
				"ITEM_GONE",
				"This weapon changed meanwhile. Nothing was spent or changed; try again."
			);
		}
	}
	return {
		after,
		before: wear,
		itemId: String(row._id),
		message: MESSAGES[outcome](after.percent),
		outcome,
	};
}

/**
 * Spend one of the owner's Weapon Repair Kits (`toolId`) on one of their worn
 * custom weapons (`itemId`). `rand` picks the outcome in tests: 0 up to 1.
 */
export function repairWeapon(
	ids: UseToolInput,
	rand?: number
): Promise<RepairResult> {
	return withTransaction((session) => repairIn(session, ids, rand));
}
