// Lottery auto buy and safe tries do all their work in one transaction, inside
// their own request. They leave a finished job in that same transaction, so a
// result the page never got (closed tab, lost answer) can still be looked at.
import type { BulkDetail } from "@hype/contracts/bulk-jobs";
import { BULK_JOB_KEEP_MS, BulkJobModel, mongoose } from "@hype/db";

import { stored } from "./drops";
import type { Session } from "./types";

type RecordedDetail = Extract<BulkDetail, { kind: "lottery" | "safe" }>;

/** An id for the job, so the kept answer can already name it. */
export const newJobId = (): string => String(new mongoose.Types.ObjectId());

/** Saves the finished job `jobId` with its answer. */
export async function recordFinished(
	input: {
		detail: RecordedDetail;
		done: number;
		jobId: string;
		total: number;
		userId: string;
	},
	session: Session
): Promise<void> {
	const finishedAt = new Date();
	await BulkJobModel.create(
		[
			{
				_id: new mongoose.Types.ObjectId(input.jobId),
				detail: stored(input.detail),
				done: input.done,
				expiresAt: new Date(finishedAt.getTime() + BULK_JOB_KEEP_MS),
				finishedAt,
				// The route's Idempotency-Key already makes a repeat one batch.
				key: input.jobId,
				kind: input.detail.kind,
				status: "done",
				total: input.total,
				userId: input.userId,
			},
		],
		{ session }
	);
}
