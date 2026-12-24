// Player and content reports on the staff console (#1629): what the report
// form, the Report buttons on posts, comments, threads, contracts and trades,
// the behaviour categories of the new-ticket form and the in-game `!report`
// menu send in. They have records of their own, no support ticket, with their
// list and detail page at /admin/reports. Shared by the API
// (/api/support/admin/reports) and the staff console. Statuses and sorting
// are the ones of the bug reports (./bug-reports.ts).
import { z } from "zod";

import {
	BUG_REPORT_LIMITS,
	BUG_REPORT_SET_STATUSES,
	BUG_REPORT_SORTS,
	BUG_REPORT_STATUSES,
	reportPersonSchema,
} from "./bug-reports";

/** The admin section that holds player and content reports. */
export const REPORTS_PATH = "/admin/reports";

/**
 * Categories of the reports group (the server's category registry; a test
 * keeps the two equal).
 */
export const REPORT_CATEGORIES = [
	"Player Report",
	"Cheating",
	"Griefing",
	"Harrassment",
	"Spam",
	"Abusive Chat",
	"Abuse of Power",
	"Report Post",
	"Report Comment",
	"Report Thread",
	"Report Contract",
	"Report Trade Post",
	"Report Trade",
	"Report Profile Theme",
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const REPORT_LIMITS = {
	message: BUG_REPORT_LIMITS.message,
	/** Rows a page of the list holds. */
	page: BUG_REPORT_LIMITS.page,
	/** In-game name of the reported player. */
	player: 64,
	subject: BUG_REPORT_LIMITS.subject,
} as const;

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** GET /api/support/admin/reports */
export const reportListQuery = z.object({
	category: z.enum(REPORT_CATEGORIES).optional(),
	cursor: z.string().max(512).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(REPORT_LIMITS.page),
	/** Subject, category or #number. */
	q: z.string().trim().max(100).optional(),
	/** User id of the player who reported it. */
	reporter: z.string().regex(OBJECT_ID).optional(),
	sort: z.enum(BUG_REPORT_SORTS).default("newest"),
	status: z.enum(BUG_REPORT_STATUSES).default("open"),
});
export type ReportListQuery = z.input<typeof reportListQuery>;

/** POST /api/support/admin/reports: log a report for a player. */
export const reportCreateInput = z.object({
	category: z.enum(REPORT_CATEGORIES).default("Player Report"),
	message: z.string().trim().min(1).max(REPORT_LIMITS.message),
	/** In-game name of the reported player; empty: not about one player. */
	player: z.string().trim().max(REPORT_LIMITS.player).default(""),
	/** User id of the player it is logged for. */
	reporterId: z.string().regex(OBJECT_ID),
	subject: z.string().trim().min(1).max(REPORT_LIMITS.subject),
});
export type ReportCreateInput = z.input<typeof reportCreateInput>;

/** PATCH /api/support/admin/reports/:number: the fields sent change. */
export const reportUpdateInput = z.object({
	category: z.enum(REPORT_CATEGORIES).optional(),
	message: z.string().trim().min(1).max(REPORT_LIMITS.message).optional(),
	status: z.enum(BUG_REPORT_SET_STATUSES).optional(),
	subject: z.string().trim().min(1).max(REPORT_LIMITS.subject).optional(),
});
export type ReportUpdateInput = z.input<typeof reportUpdateInput>;

export const reportRowSchema = z.object({
	/** What it is about: a player by name, or a post, comment, thread… by id. */
	about: z.object({ id: z.string(), type: z.string() }).nullable(),
	category: z.string(),
	createdAt: z.string(),
	lastReplyAt: z.string().nullable(),
	number: z.number().int(),
	replyCount: z.number().int(),
	reporter: reportPersonSchema,
	/** Where it came from: site, discord, steam or game. */
	source: z.string(),
	/** Legacy ticket status: 0 Closed, 1 Open, 2 Support Reply, 3 User Reply. */
	status: z.number().int(),
	statusLabel: z.string(),
	subject: z.string(),
});
export type ReportRow = z.infer<typeof reportRowSchema>;

export const reportListResponse = z.object({
	items: z.array(reportRowSchema),
	/** Pass as `cursor` for the next page; null = the last page. */
	nextCursor: z.string().nullable(),
	/** The player of the reporter filter, so the page can name them. */
	reporter: reportPersonSchema.nullable(),
});
export type ReportListResponse = z.infer<typeof reportListResponse>;

export const reportDetailSchema = reportRowSchema.extend({
	/** The report as written (markdown), for the edit dialog. */
	message: z.string(),
});
export type ReportDetail = z.infer<typeof reportDetailSchema>;

export const reportCreatedSchema = z.object({ number: z.number().int() });
export const reportDeletedSchema = z.object({ ok: z.literal(true) });
