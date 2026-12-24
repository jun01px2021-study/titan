// What enchanting (./enchant.ts, #298) and combining (./combine.ts, #265) check
// on the copy itself, for the window of an item and again inside the upgrade.
import { UPGRADE_CHANGED } from "@hype/contracts/item-upgrade-schema";
import type { mongoose } from "@hype/db";

import { tradedCopies } from "./auto-slot-rules";
import { InventoryError } from "./errors";
import type { Id } from "./items";
import { isWorn } from "./worn-now";
import { isWrapped, wrappedMessage } from "./wrapped";

type Session = mongoose.ClientSession | null;

interface CheckedCopy {
	_id: Id;
	itemId: Id;
	quantity?: number | null;
	userId: Id;
	wrap?: unknown;
}

/** Why this copy can not be `action` ("enchanted") now, or null when it can. */
export async function copyBlock(
	copy: CheckedCopy,
	action: string,
	{ session = null, worn = false }: { session?: Session; worn?: boolean } = {}
): Promise<string | null> {
	if (isWrapped(copy)) {
		return wrappedMessage(action);
	}
	if ((copy.quantity ?? 1) !== 1) {
		return `An old stack of items cannot be ${action}.`;
	}
	if (!worn && (await isWorn(copy, session))) {
		return `You wear this item. Unequip it first, then it can be ${action}.`;
	}
	return (await tradedCopies(copy.userId, session)).has(String(copy._id))
		? `This item is in an open trade, so it cannot be ${action}.`
		: null;
}

export const upgradeBlocked = (message: string) =>
	new InventoryError(409, "UPGRADE_BLOCKED", message);

export const notUpgradeable = (message: string) =>
	new InventoryError(400, "NOT_UPGRADEABLE", message);

export const upgradeChanged = (message: string) =>
	new InventoryError(409, UPGRADE_CHANGED, message);
