// Bulk job "chests": every chest opens through openChest, with the odds, the
// Golden Key, the Chemistry Set and the records of a single opening.
import { bulkLeftCount } from "@hype/contracts/bulk-jobs";
import type { ChestResult } from "@hype/contracts/inventory";

import { nextChestIds } from "../inventory/chest-list";
import { openChest } from "../inventory/chests";
import { InventoryError } from "../inventory/errors";
import type { Owner } from "../inventory/items";
import { nextOfList } from "./pick";
import type { BulkGain, BulkHandler, BulkPicker } from "./types";

/** Chests that share one transaction, so one wait for the disk (#1467). */
const CHESTS_PER_GROUP = 10;

/** The chosen chests, or the next ones in list order ("open N"). */
function chestPicker({ userId }: Owner): BulkPicker {
	// The list is read once per claim: every read goes through all chests.
	let queue: string[] = [];
	return async (job, want) => {
		if (job.pick?.ids?.length) {
			return nextOfList(job, want);
		}
		if (queue.length === 0) {
			const skip = new Set(job.failedIds.map(String));
			const itemId = job.pick?.itemId ? String(job.pick.itemId) : undefined;
			const count = bulkLeftCount(job) + skip.size;
			const ids = await nextChestIds(userId, count, 0, itemId);
			queue = ids.filter((id) => !skip.has(id));
		}
		return queue.splice(0, want);
	};
}

function gainsOf({ chemistrySet, item, level, unusual }: ChestResult) {
	const { shiny, weaponName } = item;
	const gains: BulkGain[] = [{ item, level, shiny, unusual, weaponName }];
	if (chemistrySet) {
		gains.push({ bonus: true, item: chemistrySet });
	}
	return gains;
}

export const chestsHandler: BulkHandler = {
	groupSize: CHESTS_PER_GROUP,
	paid: true,
	picker: chestPicker,
	refused: (error): error is InventoryError => error instanceof InventoryError,
	async work(_job, owner, ids, session) {
		const results: ChestResult[] = [];
		for (const id of ids) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction runs one query at a time
			results.push(await openChest(owner, id, {}, session));
		}
		return { gains: results.flatMap(gainsOf), results };
	},
};
