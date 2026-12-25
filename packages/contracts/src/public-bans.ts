// The public Ban Board (titantf/titan#433): every ban, SourceBans style, for
// anyone signed in or not, and the mutes and gags of the old SourceBans
// (history only: nobody is muted by them now). GET /api/core/bans pages the
// whole list; GET /api/social/profiles/:steamId/bans is one player's history
// for their profile. Only public fields: never an address, a staff note, an
// email, who issued or lifted a ban, or appeal text.
import { z } from "zod";

/** Where a ban stands: in force, run out, or lifted early by staff. */
export const PUBLIC_BAN_STATUSES = ["active", "expired", "lifted"] as const;
export type PublicBanStatus = (typeof PUBLIC_BAN_STATUSES)[number];

/** The Ban Board's status filter: one status, or every ban. */
export const PUBLIC_BAN_FILTERS = ["all", ...PUBLIC_BAN_STATUSES] as const;
export type PublicBanFilter = (typeof PUBLIC_BAN_FILTERS)[number];

/** An old SourceBans mute (voice chat) or gag (text chat). */
export const PUBLIC_COMM_TYPES = ["mute", "gag"] as const;
export type PublicCommType = (typeof PUBLIC_COMM_TYPES)[number];

export const PUBLIC_BAN_TYPES = ["ban", ...PUBLIC_COMM_TYPES] as const;
export type PublicBanType = (typeof PUBLIC_BAN_TYPES)[number];

/**
 * The type filter: one type, or all of them. Without it both routes answer
 * bans only, as they did before mutes and gags came.
 */
export const PUBLIC_BAN_TYPE_FILTERS = ["all", ...PUBLIC_BAN_TYPES] as const;
export type PublicBanTypeFilter = (typeof PUBLIC_BAN_TYPE_FILTERS)[number];

/** The banned player as the board shows them. */
export const publicBanPlayerSchema = z.object({
	avatar: z.string(),
	name: z.string(),
	steamId: z.string(),
});
export type PublicBanPlayer = z.infer<typeof publicBanPlayerSchema>;

export const publicBanSchema = z.object({
	/** True when the ban covers every game server and the website. */
	allServers: z.boolean(),
	/** When it was issued (ISO). */
	createdAt: z.string(),
	/** When it runs out (ISO); null for a permanent ban. */
	expiresAt: z.string().nullable(),
	/**
	 * The ban number: the legacy id for an imported ban, "SB-<number>" for an
	 * old mute or gag, else the row id.
	 */
	id: z.string(),
	permanent: z.boolean(),
	player: publicBanPlayerSchema,
	reason: z.string(),
	/** Where a limited ban applies ("Server #12", "Mode mvm"); empty when allServers. */
	servers: z.array(z.string()),
	/** An old mute or gag is never active: it ended with SourceBans. */
	status: z.enum(PUBLIC_BAN_STATUSES),
	type: z.enum(PUBLIC_BAN_TYPES),
});
export type PublicBan = z.infer<typeof publicBanSchema>;

/** One page of the Ban Board, newest first. */
export const publicBanPageSchema = z.object({
	items: z.array(publicBanSchema),
	limit: z.number().int(),
	page: z.number().int(),
	pages: z.number().int(),
	total: z.number().int(),
});
export type PublicBanPage = z.infer<typeof publicBanPageSchema>;

/** A player's ban history for their profile, newest first. */
export const playerBanHistorySchema = z.object({
	/** True while at least one of their bans is in force, for any `type`. */
	active: z.boolean(),
	items: z.array(publicBanSchema),
	/** Everything on record of the asked type, also past the ones listed. */
	total: z.number().int(),
});
export type PlayerBanHistory = z.infer<typeof playerBanHistorySchema>;
