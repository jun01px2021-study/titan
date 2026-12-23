// Reported comments fold (#201): a comment someone reported is folded for
// them ("Show anyway" opens it), and once several players report it, it is
// folded for everyone until staff close those reports. Staff can close a
// report with "show it again" (restoreReportedComment in
// ./submissions/report-review.ts), which stamps `restoredAt` on every report
// of that comment so it never folds again for those reports.
import type { CommentFold, CommentReportType } from "@hype/contracts/support";
import { SupportTicketModel, TICKET_STATUS } from "@hype/db";

/** Distinct players with open reports that fold a comment for everyone. */
export const FOLD_FOR_ALL_AT = 3;

interface ReportRow {
	ref: { id: string };
	status: number;
	userId: { toString: () => string };
}

/** Fold reason per comment id for this viewer; comments not in the map show. */
export async function commentFolds(
	type: CommentReportType,
	comments: readonly { authorId: string | null; id: string }[],
	viewerId: string | null
): Promise<Map<string, CommentFold>> {
	const folds = new Map<string, CommentFold>();
	if (comments.length === 0) {
		return folds;
	}
	const rows = await SupportTicketModel.find(
		{
			"ref.id": { $in: comments.map((c) => c.id) },
			"ref.type": type,
			restoredAt: { $exists: false },
		},
		{ "ref.id": 1, status: 1, userId: 1 }
	)
		.limit(2000)
		.lean<ReportRow[]>();
	const mine = new Set<string>();
	const open = new Map<string, Set<string>>();
	for (const row of rows) {
		const reporter = String(row.userId);
		if (viewerId && reporter === viewerId) {
			mine.add(row.ref.id);
		}
		if (row.status !== TICKET_STATUS.closed) {
			const set = open.get(row.ref.id) ?? new Set<string>();
			set.add(reporter);
			open.set(row.ref.id, set);
		}
	}
	for (const c of comments) {
		if (viewerId && c.authorId === viewerId) {
			continue;
		}
		if (mine.has(c.id)) {
			folds.set(c.id, "reported");
		} else if ((open.get(c.id)?.size ?? 0) >= FOLD_FOR_ALL_AT) {
			folds.set(c.id, "reviewing");
		}
	}
	return folds;
}

/** `fold` added to the serialized comments this viewer should see folded. */
export async function withFolds<
	T extends { author: { id: string } | null; id: string },
>(
	type: CommentReportType,
	items: T[],
	viewerId: string | null
): Promise<(T & { fold?: CommentFold })[]> {
	const folds = await commentFolds(
		type,
		items.map((c) => ({ authorId: c.author?.id ?? null, id: c.id })),
		viewerId
	);
	if (folds.size === 0) {
		return items;
	}
	return items.map((c) => {
		const fold = folds.get(c.id);
		return fold ? { ...c, fold } : c;
	});
}
