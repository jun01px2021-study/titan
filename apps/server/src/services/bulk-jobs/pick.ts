// Picking what a job works on next.
import { bulkFailedCount, bulkLeftCount } from "@hype/contracts/bulk-jobs";

import type { BulkJobRow, BulkPicker } from "./types";

/**
 * The next `want` of the chosen ids. What was done and what was refused are
 * counted in order, so together they are the place in the list.
 */
export function nextOfList(job: BulkJobRow, want: number): string[] {
	const start = job.done + bulkFailedCount(job);
	return (job.pick?.ids ?? []).slice(start, start + want).map(String);
}

/**
 * The chosen chests or eggs, or the next ones that `next` finds ("open N"). It
 * is asked once per claim, as every read goes through all the player has, and
 * for more than are left: the refused ones stay in front of what it finds.
 */
export function openingPicker(
	next: (count: number, itemId?: string) => Promise<string[]>
): BulkPicker {
	let queue: string[] = [];
	return async (job, want) => {
		if (job.pick?.ids?.length) {
			return nextOfList(job, want);
		}
		if (queue.length === 0) {
			const skip = new Set(job.failedIds.map(String));
			const itemId = job.pick?.itemId ? String(job.pick.itemId) : undefined;
			const ids = await next(bulkLeftCount(job) + skip.size, itemId);
			queue = ids.filter((id) => !skip.has(id));
		}
		return queue.splice(0, want);
	};
}
