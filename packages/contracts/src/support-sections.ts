// Requests that left the support tickets for the section they belong to
// (#1629): Titanium item requests (/admin/titanium/requests), server orders
// (/admin/sponsorships/orders) and the conversations of map requests
// (/admin/servers/maps/requests/<number>). Shared by the API
// (/api/support/admin/titanium-requests, /api/support/admin/server-orders) and
// the staff console.
import { z } from "zod";

import {
	BUG_REPORT_LIMITS,
	BUG_REPORT_SORTS,
	BUG_REPORT_STATUSES,
	reportPersonSchema,
} from "./bug-reports";

export const TITANIUM_REQUESTS_PATH = "/admin/titanium/requests";
export const SERVER_ORDERS_PATH = "/admin/sponsorships/orders";
export const MAP_REQUEST_THREADS_PATH = "/admin/servers/maps/requests";

/** GET /api/support/admin/titanium-requests and /server-orders */
export const sectionListQuery = z.object({
	cursor: z.string().max(512).optional(),
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(100)
		.default(BUG_REPORT_LIMITS.page),
	/** Subject, category or #number. */
	q: z.string().trim().max(100).optional(),
	sort: z.enum(BUG_REPORT_SORTS).default("newest"),
	status: z.enum(BUG_REPORT_STATUSES).default("open"),
});
export type SectionListQuery = z.output<typeof sectionListQuery>;

export const sectionListRowSchema = z.object({
	category: z.string(),
	createdAt: z.string(),
	lastReplyAt: z.string().nullable(),
	number: z.number().int(),
	/** The player who sent it. */
	player: reportPersonSchema,
	replyCount: z.number().int(),
	/** Legacy ticket status: 0 Closed, 1 Open, 2 Support Reply, 3 User Reply. */
	status: z.number().int(),
	statusLabel: z.string(),
	subject: z.string(),
});
export type SectionListRow = z.infer<typeof sectionListRowSchema>;

export const sectionListResponse = z.object({
	items: z.array(sectionListRowSchema),
	/** Pass as `cursor` for the next page; null = the last page. */
	nextCursor: z.string().nullable(),
});
export type SectionListResponse = z.infer<typeof sectionListResponse>;
