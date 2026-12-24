// The kinds of support record and where each one is kept (#1629). Support
// tickets, bug reports and player reports have the same shape (packages/db
// support-case.ts) in collections of their own; which one a new record goes to
// follows from its category (./categories.ts), which one a number names is
// looked up here. The services that open, answer, close and list them
// (./tickets.ts and the files around it) work on the store they get from here.
import {
	BugReportMessageModel,
	BugReportModel,
	PlayerReportMessageModel,
	PlayerReportModel,
	SupportReplyModel,
	SupportTicketModel,
} from "@hype/db";

import {
	BAN_APPEAL_CATEGORY,
	BUG_GROUPS,
	categoryGroup,
	membersOf,
	REPORT_GROUP,
} from "./categories";
import type { ClientSession, ObjectIdType } from "./mongo";

export type CaseKind = "bug" | "report" | "ticket";

export interface CaseStore {
	kind: CaseKind;
	messages: typeof SupportReplyModel;
	/** What a message to a player or staff calls one: "Bug report #12". */
	name: string;
	records: typeof SupportTicketModel;
}

export const CASE_STORES: Record<CaseKind, CaseStore> = {
	bug: {
		kind: "bug",
		messages: BugReportMessageModel,
		name: "Bug report",
		records: BugReportModel,
	},
	report: {
		kind: "report",
		messages: PlayerReportMessageModel,
		name: "Report",
		records: PlayerReportModel,
	},
	ticket: {
		kind: "ticket",
		messages: SupportReplyModel,
		name: "Ticket",
		records: SupportTicketModel,
	},
};

/** The kinds that left `support_tickets` for a collection of their own. */
export const MOVED_STORES: readonly CaseStore[] = [
	CASE_STORES.bug,
	CASE_STORES.report,
];

/** Categories whose records left `support_tickets` for their own collection. */
export const MOVED_CATEGORIES: readonly string[] = [
	BAN_APPEAL_CATEGORY,
	...membersOf([...BUG_GROUPS, REPORT_GROUP]).names,
];

/** Tickets that still are tickets: the old copies of moved records are left out. */
export const REAL_TICKET = {
	category: { $nin: [...MOVED_CATEGORIES] },
};

/** Where a record of this category is kept. */
export function storeOf(category: string): CaseStore {
	const group = categoryGroup(category);
	if (group === REPORT_GROUP) {
		return CASE_STORES.report;
	}
	return BUG_GROUPS.includes(group) ? CASE_STORES.bug : CASE_STORES.ticket;
}

/**
 * Where the record with this number is kept. A ticket when nothing else has
 * it, so a number nobody uses is "not found" there.
 */
export async function storeOfNumber(
	number: number,
	session?: ClientSession
): Promise<CaseStore> {
	for (const store of MOVED_STORES) {
		// biome-ignore lint/performance/noAwaitInLoops: reads of one transaction may not run in parallel
		if (await store.records.exists({ number }).session(session ?? null)) {
			return store;
		}
	}
	return CASE_STORES.ticket;
}

/**
 * The rows of every kind, read one kind after the other. `own` is the filter
 * that keeps the old ticket copies of moved records out; put it in an `$and`
 * with the read's own category clause.
 */
export async function everyCase<T>(
	read: (
		store: CaseStore,
		own: { category?: { $nin: string[] } }
	) => Promise<T[]>
): Promise<T[]> {
	const rows = [...(await read(CASE_STORES.ticket, REAL_TICKET))];
	for (const store of MOVED_STORES) {
		// biome-ignore lint/performance/noAwaitInLoops: one kind at a time keeps the load flat
		rows.push(...(await read(store, {})));
	}
	return rows;
}

/**
 * Old tickets that were copied to a collection of their own, by id (a copy
 * keeps it). The set only shrinks: no ticket of a moved category is made any
 * more. The retention rules leave these to the record's own rule.
 */
export async function copiedTicketIds(): Promise<ObjectIdType[]> {
	const old = await CASE_STORES.ticket.records.distinct("_id", {
		category: { $in: [...MOVED_CATEGORIES] },
	});
	const kept = await Promise.all(
		MOVED_STORES.map(({ records }) =>
			records.distinct("_id", { _id: { $in: old } })
		)
	);
	return kept.flat() as ObjectIdType[];
}
