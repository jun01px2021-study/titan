// Broken weapons (#1599): a kept weapon that wore out in game stays in the
// inventory for good, and nothing can be done with it: it cannot be equipped,
// used, sold, traded, gifted, repaired, crafted with or deleted.
// `weapon.brokenAt` says so; the item gateway sets it (./item-gateway-wear.ts)
// and refuses to move or end such a copy, so no path can forget it. The paths
// a player takes also call these guards, to say why.
import { InventoryItemModel, type mongoose } from "@hype/db";
import { KEPT_WEAPON_ITEM_TYPE } from "@hype/game-contract";

import { storeCatalog } from "./catalog-cache";
import { InventoryError } from "./errors";

type Id = string | mongoose.Types.ObjectId;

/** Error code of every refusal of a broken weapon. */
export const ITEM_BROKEN = "ITEM_BROKEN";

/** Filter part: only copies that are not broken (null matches absent too). */
export const NOT_BROKEN = { "weapon.brokenAt": null } as const;

/** True for a kept weapon that broke. */
export function isBroken(row: { weapon?: object | null }): boolean {
	const weapon = row.weapon as { brokenAt?: Date | null } | null | undefined;
	return Boolean(weapon?.brokenAt);
}

/** "A broken weapon cannot be sold." */
export const brokenMessage = (action: string): string =>
	`A broken weapon cannot be ${action}.`;

/** Throw ITEM_BROKEN (409) when `row` is a broken weapon. */
export function assertNotBroken(
	row: { weapon?: object | null },
	action: string
) {
	if (isBroken(row)) {
		throw new InventoryError(409, ITEM_BROKEN, brokenMessage(action));
	}
}

/**
 * After a gateway call matched nothing: throw ITEM_BROKEN when the owner's
 * copy is there but broken, else return so the caller reports its own "gone"
 * error.
 */
export async function refuseIfBroken(
	filter: { _id: Id; userId: Id },
	action: string,
	session?: mongoose.ClientSession
): Promise<void> {
	const broken = await InventoryItemModel.exists({
		...filter,
		"weapon.brokenAt": { $ne: null },
	}).session(session ?? null);
	if (broken) {
		throw new InventoryError(409, ITEM_BROKEN, brokenMessage(action));
	}
}

/**
 * Filter part that leaves a player's broken weapons out of a list. They are
 * looked up first, by the item index, and left out by `_id`: the list's own
 * indexes hold `_id` and not `weapon` (as in ./present-view.ts).
 */
export async function withoutBroken(
	userId: mongoose.Types.ObjectId
): Promise<Record<string, unknown>> {
	const kept = [...(await storeCatalog()).values()].filter(
		(item) => item.type === KEPT_WEAPON_ITEM_TYPE
	);
	const rows = await InventoryItemModel.find(
		{
			itemId: { $in: kept.map((item) => item.id) },
			userId,
			"weapon.brokenAt": { $ne: null },
		},
		{ _id: 1 }
	).lean();
	return rows.length > 0
		? { $and: [{ _id: { $nin: rows.map((row) => row._id) } }] }
		: {};
}
