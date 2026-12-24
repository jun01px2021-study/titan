// The popularity counter of the shop (`StoreItem.sold`), bumped by ./purchase.
import { StoreItemModel } from "@hype/db";

import { logEvent } from "../../lib/request-log";
import type { PurchaseLine } from "./purchase";
import type { ClientSession } from "./types";

function soldCounts(lines: PurchaseLine[]): Map<string, number> {
	const counts = new Map<string, number>();
	for (const l of lines) {
		const key = String(l.item._id);
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	return counts;
}

/** Count the units of a purchase as sold. */
export function bumpSold(lines: PurchaseLine[], session?: ClientSession) {
	const counts = soldCounts(lines);
	if (!counts.size) {
		return Promise.resolve();
	}
	return StoreItemModel.bulkWrite(
		[...counts].map(([id, n]) => ({
			updateOne: { filter: { _id: id }, update: { $inc: { sold: n } } },
		})),
		{ ordered: false, ...(session ? { session } : {}) }
	).then(() => undefined);
}

/**
 * The popularity counter (`StoreItem.sold`) is bumped after the money
 * transaction commits, outside it: every buyer of one item would otherwise
 * write the same StoreItem document inside a snapshot transaction, and
 * concurrent purchases of a popular item failed with WriteConflict. The
 * counter is best-effort (a crash between commit and bump loses one bump).
 */
export async function bumpSoldAfterCommit(
	lines: PurchaseLine[]
): Promise<void> {
	try {
		await bumpSold(lines);
	} catch (error) {
		// The purchase itself succeeded: a warning on its wide event.
		logEvent("warn", { action: "shop.sold_counter_failed" }, error);
	}
}
