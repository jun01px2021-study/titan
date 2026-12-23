// Picking from a list the player chose.
import { bulkFailedCount } from "@hype/contracts/bulk-jobs";

import type { BulkJobRow } from "./types";

/**
 * The next `want` of the chosen ids. What was done and what was refused are
 * counted in order, so together they are the place in the list.
 */
export function nextOfList(job: BulkJobRow, want: number): string[] {
	const start = job.done + bulkFailedCount(job);
	return (job.pick?.ids ?? []).slice(start, start + want).map(String);
}
