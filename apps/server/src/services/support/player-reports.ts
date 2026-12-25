// Player and content reports on the staff console (#1629): their own
// collection (./cases.ts), at /admin/reports. Read side here; create, edit and
// delete in ./player-report-write.ts; the approval that pays reward tickets
// and "show it again" in ./submissions/report-review.ts.
//
//   GET /api/support/admin/reports?status&category&reporter&q&sort&cursor
//   GET /api/support/admin/reports/:number
import { highestRole } from "@hype/auth";
import type {
	ReportCategory,
	ReportDetail,
	ReportListResponse,
	ReportRow,
} from "@hype/contracts/admin-reports";
import type {
	BugReportSort,
	BugReportStatus,
} from "@hype/contracts/bug-reports";
import type { TicketSource } from "@hype/contracts/support";
import { PlayerReportModel } from "@hype/db";
import { cursorPage } from "@hype/db/lib/pagination";

import { bansOfReport } from "../admin/ban-report";
import { bugCursorFilter, personOf } from "./bug-reports";
import { supportNotFound } from "./errors";
import { noteMessageRead } from "./message-report-audit";
import { type ClientSession, ObjectId, type ObjectIdType } from "./mongo";
import { loadPeople, type PersonSummary, personOrUnknown } from "./people";
import { reportedContent } from "./reported-content";
import { reportedPlayer } from "./reported-player";
import type { StoredAttachment } from "./ticket-attachments";
import { statusLabel } from "./ticket-list";
import { allOf, searchFilter, statusFilter } from "./ticket-query";
import type { Actor } from "./tickets";

/** The list's filters, parsed (the route's zod schema). */
export interface ReportQuery {
	category?: ReportCategory;
	cursor?: string;
	limit: number;
	q?: string;
	reporter?: string;
	sort: BugReportSort;
	status: BugReportStatus;
}

/** Mongo filter of the list, without the cursor. */
export const reportFilter = (query: Omit<ReportQuery, "limit">) =>
	allOf(
		statusFilter(query.status),
		query.category ? { category: query.category } : {},
		query.reporter ? { userId: new ObjectId(query.reporter) } : {},
		searchFilter(query.q ?? null)
	);

/** The fields a row shows. */
const REPORT_ROW_FIELDS = {
	category: 1,
	createdAt: 1,
	lastReplyAt: 1,
	number: 1,
	ref: 1,
	replyCount: 1,
	source: 1,
	status: 1,
	subject: 1,
	userId: 1,
} as const;

export interface ReportDoc {
	_id: ObjectIdType;
	attachments?: StoredAttachment[] | null;
	category: string;
	createdAt: Date;
	lastReplyAt?: Date | null;
	message?: string;
	number: number;
	ref?: {
		id?: string | null;
		/** Player reports: the reported player's SteamID64 (#2061). */
		steamId?: string | null;
		type?: string | null;
	} | null;
	replyCount?: number;
	source?: TicketSource | null;
	status: number;
	subject: string;
	userId: ObjectIdType;
}

function reportRowOf(
	t: ReportDoc,
	people: Map<string, PersonSummary>
): ReportRow {
	const { id, steamId, type } = t.ref ?? {};
	return {
		about: id && type ? { id, ...(steamId ? { steamId } : {}), type } : null,
		category: t.category,
		createdAt: new Date(t.createdAt).toISOString(),
		lastReplyAt: t.lastReplyAt ? new Date(t.lastReplyAt).toISOString() : null,
		number: t.number,
		replyCount: t.replyCount ?? 0,
		reporter: personOf(personOrUnknown(people, t.userId)),
		source: t.source ?? "site",
		status: t.status,
		statusLabel: statusLabel(t.status),
		subject: t.subject,
	};
}

/** GET /api/support/admin/reports: one page, newest (or oldest) first. */
export async function listReports(
	query: ReportQuery
): Promise<ReportListResponse> {
	const direction = query.sort === "newest" ? -1 : 1;
	const docs = await PlayerReportModel.find(
		allOf(reportFilter(query), bugCursorFilter(query.cursor, query.sort))
	)
		.sort({ number: direction })
		.limit(query.limit + 1)
		.select(REPORT_ROW_FIELDS)
		.lean<ReportDoc[]>();
	const page = cursorPage(docs, query.limit, (d) => ({
		id: d._id,
		v: d.number,
	}));
	const people = await loadPeople([
		...page.items.map((d) => d.userId),
		...(query.reporter ? [query.reporter] : []),
	]);
	return {
		items: page.items.map((d) => reportRowOf(d, people)),
		nextCursor: page.nextCursor,
		reporter: query.reporter
			? personOf(personOrUnknown(people, query.reporter))
			: null,
	};
}

/** The report with this number (404 for any other record's). */
export async function loadReport(
	number: number,
	session?: ClientSession
): Promise<ReportDoc> {
	const report = await PlayerReportModel.findOne({ number })
		.select({ ...REPORT_ROW_FIELDS, attachments: 1, message: 1 })
		.session(session ?? null)
		.lean<ReportDoc | null>();
	if (!report) {
		throw supportNotFound("This report does not exist.");
	}
	return report;
}

/**
 * GET /api/support/admin/reports/:number, with what it is about as `actor`
 * may see and moderate it, the reported player and the bans given from it.
 */
export async function getReport(
	number: number,
	actor: Actor
): Promise<ReportDetail> {
	const report = await loadReport(number);
	const row = reportRowOf(report, await loadPeople([report.userId]));
	await noteMessageRead(actor, number, row.about);
	const content = await reportedContent(number, row.about, {
		id: actor.userId,
		name: actor.name,
		role: highestRole(actor.role),
		steamId: actor.steamId,
	});
	const message = report.message ?? "";
	const [bans, reported] = await Promise.all([
		bansOfReport(number),
		reportedPlayer({
			about: row.about,
			content,
			message,
			reporterId: String(report.userId),
		}),
	]);
	return { ...row, bans, content, message, reported };
}
