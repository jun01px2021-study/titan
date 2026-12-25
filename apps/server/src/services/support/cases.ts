// The kinds of support record and where each one is kept (#1629). Support
// tickets, bug reports, player reports, Titanium item requests and the
// conversations of staff applications, sponsorship requests, map requests and
// server orders have the same shape (packages/db
// support-case.ts) in collections of their own; which one a new record goes to
// follows from its category (./categories.ts), which one a number names is
// looked up here. The services that open, answer, close and list them
// (./tickets.ts and the files around it) work on the store they get from here.
import { SPONSORSHIP_TICKET_CATEGORY } from "@hype/contracts/admin-sponsorships";
import {
	ApplicationMessageModel,
	ApplicationThreadModel,
	BugReportMessageModel,
	BugReportModel,
	MapRequestMessageModel,
	MapRequestThreadModel,
	PlayerReportMessageModel,
	PlayerReportModel,
	SponsorOrderMessageModel,
	SponsorOrderThreadModel,
	SponsorshipMessageModel,
	SponsorshipThreadModel,
	SupportReplyModel,
	SupportTicketModel,
	TitaniumRequestMessageModel,
	TitaniumRequestModel,
} from "@hype/db";

import {
	APPLICATION_CATEGORIES,
	BAN_APPEAL_CATEGORY,
	BUG_GROUPS,
	categoryGroup,
	MAP_REQUEST_GROUP,
	membersOf,
	ORDER_CATEGORIES,
	REPORT_GROUP,
	SECTION_CATEGORIES,
	TITANIUM_CATEGORY,
} from "./categories";
import type { ClientSession, ObjectIdType } from "./mongo";

export type CaseKind =
	| "application"
	| "bug"
	| "map-request"
	| "order"
	| "report"
	| "sponsorship"
	| "ticket"
	| "titanium";

export interface CaseStore {
	kind: CaseKind;
	messages: typeof SupportReplyModel;
	/** What a message to a player or staff calls one: "Bug report #12". */
	name: string;
	records: typeof SupportTicketModel;
}

export const CASE_STORES: Record<CaseKind, CaseStore> = {
	application: {
		kind: "application",
		messages: ApplicationMessageModel,
		name: "Application",
		records: ApplicationThreadModel,
	},
	bug: {
		kind: "bug",
		messages: BugReportMessageModel,
		name: "Bug report",
		records: BugReportModel,
	},
	"map-request": {
		kind: "map-request",
		messages: MapRequestMessageModel,
		name: "Map request",
		records: MapRequestThreadModel,
	},
	order: {
		kind: "order",
		messages: SponsorOrderMessageModel,
		name: "Server order",
		records: SponsorOrderThreadModel,
	},
	report: {
		kind: "report",
		messages: PlayerReportMessageModel,
		name: "Report",
		records: PlayerReportModel,
	},
	sponsorship: {
		kind: "sponsorship",
		messages: SponsorshipMessageModel,
		name: "Sponsorship request",
		records: SponsorshipThreadModel,
	},
	ticket: {
		kind: "ticket",
		messages: SupportReplyModel,
		name: "Ticket",
		records: SupportTicketModel,
	},
	titanium: {
		kind: "titanium",
		messages: TitaniumRequestMessageModel,
		name: "Titanium request",
		records: TitaniumRequestModel,
	},
};

/** The kinds that left `support_tickets` for a collection of their own. */
export const MOVED_STORES: readonly CaseStore[] = [
	CASE_STORES.bug,
	CASE_STORES.report,
	CASE_STORES.application,
	CASE_STORES.sponsorship,
	CASE_STORES.order,
	CASE_STORES.titanium,
	CASE_STORES["map-request"],
];

/** Categories whose records left `support_tickets` for their own collection. */
export const MOVED_CATEGORIES: readonly string[] = [
	BAN_APPEAL_CATEGORY,
	...membersOf([...BUG_GROUPS, REPORT_GROUP]).names,
	...SECTION_CATEGORIES,
];

/** Tickets that still are tickets: the old copies of moved records are left out. */
export const REAL_TICKET = {
	category: { $nin: [...MOVED_CATEGORIES] },
};

/** Where a record of this category is kept. */
export function storeOf(category: string): CaseStore {
	if (APPLICATION_CATEGORIES.includes(category)) {
		return CASE_STORES.application;
	}
	if (category === SPONSORSHIP_TICKET_CATEGORY) {
		return CASE_STORES.sponsorship;
	}
	if (category === TITANIUM_CATEGORY) {
		return CASE_STORES.titanium;
	}
	if (ORDER_CATEGORIES.includes(category)) {
		return CASE_STORES.order;
	}
	const group = categoryGroup(category);
	if (group === REPORT_GROUP) {
		return CASE_STORES.report;
	}
	if (group === MAP_REQUEST_GROUP) {
		return CASE_STORES["map-request"];
	}
	return BUG_GROUPS.includes(group) ? CASE_STORES.bug : CASE_STORES.ticket;
}

async function storeWith(
	record: { _id: ObjectIdType } | { number: number },
	session?: ClientSession
): Promise<CaseStore> {
	for (const store of MOVED_STORES) {
		// biome-ignore lint/performance/noAwaitInLoops: reads of one transaction may not run in parallel
		if (await store.records.exists(record).session(session ?? null)) {
			return store;
		}
	}
	return CASE_STORES.ticket;
}

/**
 * Where the record with this number is kept. A ticket when nothing else has
 * it, so a number nobody uses is "not found" there.
 */
export const storeOfNumber = (number: number, session?: ClientSession) =>
	storeWith({ number }, session);

/** Same, by the id a row (an application, a sponsorship or map request, an order) points at. */
export const storeOfId = (_id: ObjectIdType, session?: ClientSession) =>
	storeWith({ _id }, session);

/** Id of the record with this number, or null. */
export async function caseIdOfNumber(
	number: number,
	session?: ClientSession
): Promise<ObjectIdType | null> {
	const { records } = await storeOfNumber(number, session);
	const row = await records
		.findOne({ number }, { _id: 1 })
		.session(session ?? null)
		.lean<{ _id: ObjectIdType }>();
	return row?._id ?? null;
}

export interface CaseSummary {
	_id: ObjectIdType;
	/** Its first text; only when asked for. */
	message?: string;
	number: number;
	status: number;
}

/**
 * Number and status by record id, for the tables that point at one (reports,
 * applications, sponsorship and map requests, server orders). A record that
 * left the tickets has the id of the ticket it was, so those are read last and
 * win.
 */
export async function casesById(
	ids: ObjectIdType[],
	opts: { message?: boolean } = {}
): Promise<Map<string, CaseSummary>> {
	const fields = {
		number: 1,
		status: 1,
		...(opts.message ? { message: 1 } : {}),
	};
	const rows = await Promise.all(
		[CASE_STORES.ticket, ...MOVED_STORES].map(({ records }) =>
			records.find({ _id: { $in: ids } }, fields).lean<CaseSummary[]>()
		)
	);
	return new Map(rows.flat().map((r) => [String(r._id), r]));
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
 * more. The retention rules leave these to the record's own rule. `scope`
 * keeps it to the tickets of one player.
 */
export async function copiedTicketIds(
	scope: { userId?: string } = {}
): Promise<ObjectIdType[]> {
	const old = await CASE_STORES.ticket.records.distinct("_id", {
		...scope,
		category: { $in: [...MOVED_CATEGORIES] },
	});
	const kept = await Promise.all(
		MOVED_STORES.map(({ records }) =>
			records.distinct("_id", { _id: { $in: old } })
		)
	);
	return kept.flat() as ObjectIdType[];
}
