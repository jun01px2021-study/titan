// Bug reports on the staff console (#1363): the tickets of the Bugs category
// group, listed and opened at /admin/bug-reports instead of the
// Support tickets queue. Read side here; create, edit and delete in
// ./bug-report-write.ts. Severity and area are the ticket's `bug` triage
// (absent on older tickets), the linked issue is its `github.issue` (#972).
//
//   GET /api/support/admin/bug-reports?status&severity&area&reporter&issue&q&sort&cursor
//   GET /api/support/admin/bug-reports/:number
import {
	BUG_UNSET,
	type BugArea,
	type BugReportDetail,
	type BugReportIssueFilter,
	type BugReportListResponse,
	type BugReportPerson,
	type BugReportRow,
	type BugReportSort,
	type BugReportStatus,
	type BugSeverity,
	bugIssueUrl,
} from "@hype/contracts/bug-reports";
import type { TicketSource } from "@hype/contracts/support";
import { SupportTicketModel } from "@hype/db";
import {
	cursorPage,
	decodeCursor,
	InvalidCursorError,
} from "@hype/db/lib/pagination";

import { groupMembers } from "./categories";
import { supportNotFound } from "./errors";
import { type ClientSession, ObjectId, type ObjectIdType } from "./mongo";
import { loadPeople, type PersonSummary, personOrUnknown } from "./people";
import type { StoredAttachment } from "./ticket-attachments";
import { statusLabel } from "./ticket-list";
import { allOf, searchFilter, statusFilter } from "./ticket-query";

type Filter = Record<string, unknown>;

/** Categories of the Bugs group (no name prefixes in this group). */
export const bugCategories = (): string[] => groupMembers("bugs").names;

export const isBugReportCategory = (category: string): boolean =>
	bugCategories().includes(category);

/** The list's filters, parsed (the route's zod schema). */
export interface BugReportQuery {
	area?: BugArea | typeof BUG_UNSET;
	cursor?: string;
	issue?: BugReportIssueFilter;
	limit: number;
	q?: string;
	reporter?: string;
	severity?: BugSeverity | typeof BUG_UNSET;
	sort: BugReportSort;
	status: BugReportStatus;
}

/** A triage filter: one value, or "unset" for tickets without one. */
function triageFilter(field: string, value: string | undefined): Filter {
	if (!value) {
		return {};
	}
	return { [field]: value === BUG_UNSET ? null : value };
}

function issueFilter(issue: BugReportIssueFilter | undefined): Filter {
	if (!issue) {
		return {};
	}
	return { "github.issue": issue === "linked" ? { $gt: 0 } : null };
}

/** Mongo filter of the list, without the cursor. */
export function bugReportFilter(query: Omit<BugReportQuery, "limit">): Filter {
	return allOf(
		{ category: { $in: bugCategories() } },
		statusFilter(query.status),
		triageFilter("bug.severity", query.severity),
		triageFilter("bug.area", query.area),
		issueFilter(query.issue),
		query.reporter ? { userId: new ObjectId(query.reporter) } : {},
		searchFilter(query.q ?? null)
	);
}

/**
 * Rows after the cursor: ticket numbers are unique, so the cursor is the last
 * row's number (with its id, as every cursor carries one).
 */
export function bugCursorFilter(
	cursor: string | undefined,
	sort: BugReportSort
): Filter {
	if (!cursor) {
		return {};
	}
	const decoded = decodeCursor(cursor);
	if (!decoded || typeof decoded.value !== "number") {
		throw new InvalidCursorError();
	}
	return { number: { [sort === "newest" ? "$lt" : "$gt"]: decoded.value } };
}

/** The ticket fields a row shows. */
export const BUG_ROW_FIELDS = {
	bug: 1,
	category: 1,
	createdAt: 1,
	github: 1,
	lastReplyAt: 1,
	number: 1,
	replyCount: 1,
	source: 1,
	status: 1,
	subject: 1,
	userId: 1,
} as const;

export interface BugTicketDoc {
	_id: ObjectIdType;
	attachments?: StoredAttachment[] | null;
	bug?: { area?: BugArea | null; severity?: BugSeverity | null } | null;
	category: string;
	createdAt: Date;
	github?: { issue?: number | null; skip?: string | null; url?: string | null };
	lastReplyAt?: Date | null;
	message?: string;
	number: number;
	replyCount?: number;
	source?: TicketSource | null;
	status: number;
	subject: string;
	userId: ObjectIdType;
}

export const personOf = (p: PersonSummary): BugReportPerson => ({
	avatar: p.avatar,
	id: p.id,
	name: p.name,
	steamId: p.steamId,
});

const iso = (date: Date | null | undefined): string | null =>
	date ? new Date(date).toISOString() : null;

export function bugRowOf(
	t: BugTicketDoc,
	people: Map<string, PersonSummary>
): BugReportRow {
	const issue = t.github?.issue ?? null;
	return {
		area: t.bug?.area ?? null,
		category: t.category,
		createdAt: new Date(t.createdAt).toISOString(),
		issue: issue ? { number: issue, url: bugIssueUrl(issue) } : null,
		lastReplyAt: iso(t.lastReplyAt),
		number: t.number,
		replyCount: t.replyCount ?? 0,
		reporter: personOf(personOrUnknown(people, t.userId)),
		severity: t.bug?.severity ?? null,
		source: t.source ?? "site",
		status: t.status,
		statusLabel: statusLabel(t.status),
		subject: t.subject,
	};
}

/** GET /api/support/admin/bug-reports: one page, newest (or oldest) first. */
export async function listBugReports(
	query: BugReportQuery
): Promise<BugReportListResponse> {
	const direction = query.sort === "newest" ? -1 : 1;
	const docs = await SupportTicketModel.find(
		allOf(bugReportFilter(query), bugCursorFilter(query.cursor, query.sort))
	)
		.sort({ number: direction })
		.limit(query.limit + 1)
		.select(BUG_ROW_FIELDS)
		.lean<BugTicketDoc[]>();
	const page = cursorPage(docs, query.limit, (d) => ({
		id: d._id,
		v: d.number,
	}));
	const people = await loadPeople([
		...page.items.map((d) => d.userId),
		...(query.reporter ? [query.reporter] : []),
	]);
	return {
		items: page.items.map((d) => bugRowOf(d, people)),
		nextCursor: page.nextCursor,
		reporter: query.reporter
			? personOf(personOrUnknown(people, query.reporter))
			: null,
	};
}

/** The bug report with this ticket number (404 for any other ticket). */
export async function loadBugTicket(
	number: number,
	session?: ClientSession
): Promise<BugTicketDoc> {
	const ticket = await SupportTicketModel.findOne({
		category: { $in: bugCategories() },
		number,
	})
		.select({ ...BUG_ROW_FIELDS, attachments: 1, message: 1 })
		.session(session ?? null)
		.lean<BugTicketDoc | null>();
	if (!ticket) {
		throw supportNotFound("This bug report does not exist.");
	}
	return ticket;
}

/** GET /api/support/admin/bug-reports/:number */
export async function getBugReport(number: number): Promise<BugReportDetail> {
	const ticket = await loadBugTicket(number);
	const people = await loadPeople([ticket.userId]);
	return {
		...bugRowOf(ticket, people),
		issueSkip: ticket.github?.skip ?? null,
		message: ticket.message ?? "",
	};
}
