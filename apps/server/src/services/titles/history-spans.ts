// Who held a board title from when until when, read from its awards
// (`daily_titles`), and the item history entries that say so (#843). Pure;
// ./history-backfill.ts reads and writes.
import { TITLE_MOVE_VIA } from "@hype/contracts/item-history";
import type { mongoose } from "@hype/db";

import type { ItemEventInput } from "../inventory/item-history";

type ObjectId = mongoose.Types.ObjectId;

/** `ref.type` of an entry rebuilt from an award row. */
export const AWARD_REF = "DailyTitle";

/** A stored award, as the spans read it. */
export interface AwardRow {
	_id: ObjectId;
	endsAt: Date;
	revokedAt?: Date | null;
	startsAt: Date;
	userId?: ObjectId | null;
}

/** One holder of a title, from when until when (null: today's holder). */
export interface TitleSpan {
	/** The award that gave it. */
	awardId: ObjectId;
	from: Date;
	to: Date | null;
	userId: string;
}

/** When the award stopped: the next one, its own end, or staff took it away. */
function endOf(row: AwardRow, next: AwardRow | undefined, now: Date): Date {
	const ends = [row.endsAt, now];
	if (next) {
		ends.push(next.startsAt);
	}
	if (row.revokedAt) {
		ends.push(row.revokedAt);
	}
	return new Date(Math.min(...ends.map((end) => end.getTime())));
}

/**
 * The holders of a title, oldest first, from its awards oldest first. A
 * player who won again right away has one span; a period in which the title
 * rested or was revoked belongs to nobody. `holder` has it now.
 */
export function titleSpans(
	rows: readonly AwardRow[],
	holder: string | null,
	now: Date
): TitleSpan[] {
	const spans: TitleSpan[] = [];
	for (const [index, row] of rows.entries()) {
		const userId = row.userId ? String(row.userId) : null;
		const next = rows[index + 1];
		const held = !next && userId !== null && userId === holder;
		const to = held ? null : endOf(row, next, now);
		if (!userId || (to && to <= row.startsAt)) {
			continue;
		}
		const before = spans.at(-1);
		if (
			before?.userId === userId &&
			before.to?.getTime() === row.startsAt.getTime()
		) {
			before.to = to;
		} else {
			spans.push({ awardId: row._id, from: row.startsAt, to, userId });
		}
	}
	return spans;
}

/** The entries of the spans after the first `created`, in order. */
export function spanEvents(
	spans: readonly TitleSpan[],
	copy: { _id: ObjectId; itemId: ObjectId; serial: number }
): ItemEventInput[] {
	return spans.flatMap((span, index) => {
		const before = spans[index - 1];
		const ref = { id: span.awardId, type: AWARD_REF };
		const events: ItemEventInput[] = [];
		if (before) {
			const back = before.userId === span.userId;
			events.push({
				at: span.from,
				event: back ? "unlocked" : "traded",
				...(back ? {} : { fromUserId: before.userId, toUserId: span.userId }),
				holderId: span.userId,
				location: "inventory",
				ref,
				row: { ...copy, quantity: 1, userId: before.userId },
				rowLocation: "inventory",
				via: TITLE_MOVE_VIA,
			});
		}
		if (span.to) {
			events.push({
				at: span.to,
				event: "revoked",
				fromUserId: span.userId,
				holderId: null,
				location: "gone",
				ref,
				row: { ...copy, quantity: 1, userId: span.userId },
				rowLocation: "inventory",
				via: "title",
			});
		}
		return events;
	});
}
