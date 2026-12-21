// Query schemas for the forum thread feed and search (GET /threads).
import { FORUM_SEARCH_SORTS, THREAD_FEEDS } from "@hype/contracts/forum";
import { z } from "zod";
import { feedCursorSchema } from "../../services/forum/feeds";
import { PUBLIC_ID_RE } from "./shared";

/** A category public id, or `all` (same as none). */
export const categoryParam = z
	.union([z.literal("all"), z.string().regex(PUBLIC_ID_RE, "Invalid category")])
	.optional()
	.transform((v) => (v === "all" ? undefined : v));

/** A search date bound: a day (`2026-12-01`) or an ISO date-time. */
const searchDate = z
	.union([z.iso.date(), z.iso.datetime({ offset: true })])
	.optional()
	.transform((v) => (v ? new Date(v) : undefined));

export const feedQuerySchema = feedCursorSchema.extend({
	category: categoryParam,
	feed: z.enum(THREAD_FEEDS).default("new"),
	/** Search only: posts on or after this date. */
	from: searchDate,
	q: z.string().max(200).optional(),
	/** Search only: best match (default), newest post or most replies. */
	sort: z.enum(FORUM_SEARCH_SORTS).optional(),
	/** Search only: posts before this date. */
	to: searchDate,
});
