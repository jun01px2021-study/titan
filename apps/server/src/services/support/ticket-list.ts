// Ticket list rows (user and staff lists) and the user's own ticket list
// (legacy tickets.php), with list search over subject, category and number.
import type { TicketSource } from "@hype/contracts/support";
import {
	TICKET_STATUS,
	TICKET_STATUS_LABELS,
	type TicketStatus,
} from "@hype/db";
import { parsePage } from "@hype/db/lib/pagination";

import {
	LIST_SEARCH_MAX_TIME_MS,
	rowWordsFilter,
	searchWords,
	underSearchCap,
} from "../core/list-search";
import { CASE_STORES, MOVED_STORES, REAL_TICKET } from "./cases";
import type { ObjectIdType } from "./mongo";

export const statusLabel = (status: number): string =>
	TICKET_STATUS_LABELS[status as TicketStatus] ?? "Closed";

export const TICKET_LIST_FIELDS = {
	category: 1,
	createdAt: 1,
	lastReplyAt: 1,
	number: 1,
	replyCount: 1,
	source: 1,
	status: 1,
	subject: 1,
	userId: 1,
} as const;

export interface TicketListDoc {
	_id: ObjectIdType;
	category: string;
	createdAt: Date;
	lastReplyAt?: Date;
	number: number;
	replyCount?: number;
	source?: TicketSource | null;
	status: number;
	subject: string;
	userId: ObjectIdType;
}

export const toListItem = (t: TicketListDoc) => ({
	category: t.category,
	createdAt: t.createdAt,
	id: String(t._id),
	lastReplyAt: t.lastReplyAt ?? null,
	number: t.number,
	replyCount: t.replyCount ?? 0,
	source: t.source ?? "site",
	status: t.status,
	statusLabel: statusLabel(t.status),
	subject: t.subject,
});

/** Fields of a ticket a search looks in (plus its number). */
const SEARCH_FIELDS = ["subject", "category"] as const;

/**
 * Own tickets, ORDER BY status DESC, id DESC (legacy). `q` keeps the tickets
 * whose subject, category or number holds every word; the user's own tickets
 * bound the scan. Bug and player reports are in the list too, from their own
 * collections (#1629): each kind gives its first rows and the page is cut from
 * them all.
 */
export async function listUserTickets(
	userId: string,
	query: {
		page?: number;
		limit?: number;
		status?: "open" | "closed";
		q?: string;
	}
) {
	const { page, limit, skip } = parsePage(query, { defaultLimit: 25 });
	const words = searchWords(query.q);
	const filter: Record<string, unknown> = {
		userId,
		...rowWordsFilter(words, { fields: SEARCH_FIELDS, numberField: "number" }),
	};
	if (query.status === "open") {
		filter.status = { $ne: TICKET_STATUS.closed };
	} else if (query.status === "closed") {
		filter.status = TICKET_STATUS.closed;
	}
	const kinds = [
		// The old copies of moved records are not tickets any more.
		{ match: { $and: [REAL_TICKET, filter] }, ...CASE_STORES.ticket },
		...MOVED_STORES.map((store) => ({ match: filter, ...store })),
	];
	const [rows, totals] = await underSearchCap(words, () =>
		Promise.all([
			Promise.all(
				kinds.map(({ match, records }) =>
					records
						.find(match, TICKET_LIST_FIELDS)
						.sort({ status: -1, number: -1 })
						.limit(skip + limit)
						.maxTimeMS(LIST_SEARCH_MAX_TIME_MS)
						.lean<TicketListDoc[]>()
				)
			),
			Promise.all(
				kinds.map(({ match, records }) =>
					records.countDocuments(match).maxTimeMS(LIST_SEARCH_MAX_TIME_MS)
				)
			),
		])
	);
	const docs = rows
		.flat()
		.sort((a, b) => b.status - a.status || b.number - a.number)
		.slice(skip, skip + limit);
	const total = totals.reduce((sum, n) => sum + n, 0);
	return {
		items: docs.map(toListItem),
		limit,
		page,
		pages: Math.max(1, Math.ceil(total / limit)),
		total,
	};
}
