// Titanium item requests and server orders on the staff console (#1629): both
// left the support tickets for their own collections (./cases.ts) and the
// section they belong to, and both are read as the same plain list. The
// conversation of one is read, answered and closed like a ticket's
// (./tickets.ts).
//
//   GET /api/support/admin/titanium-requests?status&q&sort&cursor
//   GET /api/support/admin/server-orders?status&q&sort&cursor
import type {
	SectionListQuery,
	SectionListResponse,
} from "@hype/contracts/support-sections";
import { TICKET_STATUS } from "@hype/db";
import { cursorPage } from "@hype/db/lib/pagination";

import { bugCursorFilter, personOf } from "./bug-reports";
import { CASE_STORES } from "./cases";
import { loadPeople, personOrUnknown } from "./people";
import {
	statusLabel,
	TICKET_LIST_FIELDS,
	type TicketListDoc,
} from "./ticket-list";
import { allOf, searchFilter, statusFilter } from "./ticket-query";

/** The kinds staff read here. */
export type SectionListKind = "order" | "titanium";

/** One page of a kind, newest (or oldest) first. */
export async function listSection(
	kind: SectionListKind,
	{ cursor, limit, q, sort, status }: SectionListQuery
): Promise<SectionListResponse> {
	const docs = await CASE_STORES[kind].records
		.find(
			allOf(
				statusFilter(status),
				searchFilter(q ?? null),
				bugCursorFilter(cursor, sort)
			),
			TICKET_LIST_FIELDS
		)
		.sort({ number: sort === "newest" ? -1 : 1 })
		.limit(limit + 1)
		.lean<TicketListDoc[]>();
	const page = cursorPage(docs, limit, (d) => ({ id: d._id, v: d.number }));
	const people = await loadPeople(page.items.map((d) => d.userId));
	return {
		items: page.items.map((d) => ({
			category: d.category,
			createdAt: new Date(d.createdAt).toISOString(),
			lastReplyAt: d.lastReplyAt ? new Date(d.lastReplyAt).toISOString() : null,
			number: d.number,
			player: personOf(personOrUnknown(people, d.userId)),
			replyCount: d.replyCount ?? 0,
			status: d.status,
			statusLabel: statusLabel(d.status),
			subject: d.subject,
		})),
		nextCursor: page.nextCursor,
	};
}

/** Open, or the player answered: what waits for staff. */
export const countSectionWaiting = (kind: SectionListKind): Promise<number> =>
	CASE_STORES[kind].records
		.countDocuments({
			status: { $in: [TICKET_STATUS.open, TICKET_STATUS.userReply] },
		})
		.exec();
