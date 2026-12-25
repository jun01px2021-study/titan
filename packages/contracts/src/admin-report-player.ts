// The player a report is about, and the bans staff gave from it (#2066), on
// the report's detail (./admin-reports.ts). A ban saves the number of the
// report it was given from (`banInputSchema.reportNumber` in ./admin.ts).
import { z } from "zod";

/** Field names of the staff player rows, so a picked player fits too. */
export const reportedPlayerSchema = z.object({
	avatar: z.string(),
	/** Locked out of the website now. */
	banned: z.boolean(),
	id: z.string(),
	name: z.string(),
	role: z.string(),
	steamId: z.string(),
});
export type ReportedPlayer = z.infer<typeof reportedPlayerSchema>;

/**
 * How sure the site is who was reported. `certain`: one Steam ID or profile
 * link, or the writer of the reported content. `name`: one player has exactly
 * the typed name. `unsure`: several players fit. `none`: nobody fits. Only a
 * certain player may be banned without staff picking them first.
 */
export const REPORTED_MATCHES = ["certain", "name", "unsure", "none"] as const;

export const reportedSchema = z.object({
	match: z.enum(REPORTED_MATCHES),
	/** The players who fit; one for `certain` and `name`, none for `none`. */
	players: z.array(reportedPlayerSchema),
	/** The name or Steam ID the report gives; null when it gives none. */
	typed: z.string().nullable(),
});
export type Reported = z.infer<typeof reportedSchema>;

/** One ban given from the report, also when it was lifted later. */
export const reportBanSchema = z.object({
	/** The staff member who gave it. */
	by: z.object({ id: z.string(), name: z.string() }).nullable(),
	createdAt: z.string(),
	/** Null for a ban for good. */
	expiresAt: z.string().nullable(),
	id: z.string(),
	permanent: z.boolean(),
	/** Null when the account is gone. */
	player: reportedPlayerSchema.nullable(),
	reason: z.string(),
	revokedAt: z.string().nullable(),
	/** `["*"]`: every server and the website; else those game servers only. */
	servers: z.array(z.string()),
});
export type ReportBan = z.infer<typeof reportBanSchema>;
