// Ban appeals in the staff console (/admin/ban-appeals, #1629): their own
// records, list and page, no longer a support ticket. Each one shows the ban,
// earlier bans and appeals, the staff vote, staff notes and the conversation,
// and is decided there: accepting lifts the ban, shortening moves its end,
// denying keeps it. Shared by the API (/api/admin/ban-appeals) and the
// console. The player's side is in ./ban-appeal.ts.
import { z } from "zod";

import {
	BAN_APPEAL_STATUSES,
	BAN_APPEAL_TEXT_MAX,
	BAN_APPEAL_TEXT_MIN,
	banAppealMessageSchema,
} from "./ban-appeal";

/** Status filter of the list: every one, the two open ones, or one of them. */
export const BAN_APPEAL_STATUS_FILTERS = [
	"all",
	"open",
	...BAN_APPEAL_STATUSES,
] as const;
export type BanAppealStatusFilter = (typeof BAN_APPEAL_STATUS_FILTERS)[number];

/** Date filter: sent in the last 7, 30, 90 or 365 days. */
export const BAN_APPEAL_DATE_FILTERS = [
	"all",
	"7d",
	"30d",
	"90d",
	"365d",
] as const;
export type BanAppealDateFilter = (typeof BAN_APPEAL_DATE_FILTERS)[number];

/** Days of each date filter. */
export const BAN_APPEAL_DATE_DAYS: Record<
	Exclude<BanAppealDateFilter, "all">,
	number
> = { "7d": 7, "30d": 30, "90d": 90, "365d": 365 };

export const BAN_APPEAL_NOTE_MAX = 2000;
export const BAN_APPEAL_REASON_MIN = 10;
export const BAN_APPEAL_REASON_MAX = 1000;
/** Longest ban an appeal can be shortened to: ten years, in minutes. */
export const BAN_APPEAL_SHORTEN_MAX_MINUTES = 60 * 24 * 365 * 10;

const person = z.object({
	avatar: z.string().nullable(),
	/** Null when the player has no account any more. */
	id: z.string().nullable(),
	name: z.string(),
	/** Their current site role (user, mod, admin, root). */
	role: z.string(),
	steamId: z.string().nullable(),
});

const staffRef = z.object({ id: z.string(), name: z.string() }).nullable();

/** A ban as staff see it next to an appeal. */
export const appealBanSchema = z.object({
	bannedBy: staffRef,
	/** ISO time; null for a permanent ban. */
	expiresAt: z.string().nullable(),
	/** Null for a ban copied from the old site without its row. */
	id: z.string().nullable(),
	/** ISO time. */
	issuedAt: z.string().nullable(),
	/** "Permanent", or how long it was given for. */
	length: z.string(),
	permanent: z.boolean(),
	reason: z.string(),
	/** ISO time the ban was lifted; null while it was never lifted. */
	revokedAt: z.string().nullable(),
	/** Where it holds, in words ("all servers"). */
	scope: z.string(),
});
export type AppealBan = z.infer<typeof appealBanSchema>;

export const adminBanAppealRowSchema = z.object({
	/** The ban as it was when the appeal was sent; null when not recorded. */
	ban: appealBanSchema.nullable(),
	/** ISO time. */
	createdAt: z.string(),
	id: z.string(),
	/** ISO time of the last message, the appeal itself included. */
	lastMessageAt: z.string(),
	number: z.number().int(),
	player: person,
	status: z.enum(BAN_APPEAL_STATUSES),
	/** The player wrote last and it is still open. */
	waiting: z.boolean(),
});
export type AdminBanAppealRow = z.infer<typeof adminBanAppealRowSchema>;

export const adminBanAppealListResponse = z.object({
	items: z.array(adminBanAppealRowSchema),
	/** Pass as `cursor` for the next page; null = the last page. */
	nextCursor: z.string().nullable(),
});
export type AdminBanAppealListResponse = z.infer<
	typeof adminBanAppealListResponse
>;

export const banAppealNoteSchema = z.object({
	author: z.string(),
	/** ISO time. */
	createdAt: z.string(),
	id: z.string(),
	text: z.string(),
});
export type BanAppealNote = z.infer<typeof banAppealNoteSchema>;

/** The staff vote linked to the appeal (/admin/ban-reviews/:id). */
export const banAppealVoteSchema = z.object({
	id: z.string(),
	lift: z.number().int(),
	/** The vote is still running. */
	open: z.boolean(),
	required: z.number().int(),
	uphold: z.number().int(),
	votes: z.array(
		z.object({
			choice: z.enum(["lift", "uphold"]),
			/** ISO time. */
			createdAt: z.string(),
			reason: z.string(),
			voter: z.string(),
		})
	),
});
export type BanAppealVote = z.infer<typeof banAppealVoteSchema>;

/** Something on record about the player: a report against them. */
export const banAppealEvidenceSchema = z.object({
	/** ISO time. */
	createdAt: z.string(),
	/** The page it is on in the staff console. */
	href: z.string(),
	id: z.string(),
	text: z.string(),
	title: z.string(),
});
export type BanAppealEvidence = z.infer<typeof banAppealEvidenceSchema>;

/** Whether the caller may take a decision, and if not, why. */
const allowed = z.object({
	ok: z.boolean(),
	/** Why not, or what happens instead of an instant decision. */
	text: z.string().nullable(),
});

export const adminBanAppealDetailSchema = adminBanAppealRowSchema.extend({
	/** Staff member who added it on the player's behalf; null = the player. */
	addedBy: staffRef,
	/** The player's bans, newest first. */
	bans: z.array(appealBanSchema),
	can: z.object({
		accept: allowed,
		deny: allowed,
		reply: allowed,
		shorten: allowed,
	}),
	/** The ban that holds now; null when the player is not banned. */
	currentBan: appealBanSchema.nullable(),
	/** ISO time. */
	decidedAt: z.string().nullable(),
	decidedBy: staffRef,
	/** Staff's reason for the decision; the player never sees it. */
	decisionNote: z.string().nullable(),
	/** The player's other appeals, newest first. */
	earlier: z.array(
		z.object({
			createdAt: z.string(),
			number: z.number().int(),
			status: z.enum(BAN_APPEAL_STATUSES),
		})
	),
	evidence: z.array(banAppealEvidenceSchema),
	/** The appeal's text as written, to edit one staff added. */
	message: z.string(),
	/** Oldest first; the first one is the appeal itself. */
	messages: z.array(banAppealMessageSchema),
	/** Oldest first. Only staff see them. */
	notes: z.array(banAppealNoteSchema),
	vote: banAppealVoteSchema.nullable(),
});
export type AdminBanAppealDetail = z.infer<typeof adminBanAppealDetailSchema>;

/** POST /api/admin/ban-appeals: add one a player sent somewhere else. */
export const banAppealCreateSchema = z.object({
	message: z.string().trim().min(BAN_APPEAL_TEXT_MIN).max(BAN_APPEAL_TEXT_MAX),
	/** The banned player: SteamID in any format. */
	steamId: z.string().trim().min(1).max(64),
});
export type BanAppealCreateInput = z.infer<typeof banAppealCreateSchema>;

/** PATCH /api/admin/ban-appeals/:number. */
export const banAppealUpdateSchema = z
	.object({
		/** Only for an appeal staff added themselves. */
		message: z
			.string()
			.trim()
			.min(BAN_APPEAL_TEXT_MIN)
			.max(BAN_APPEAL_TEXT_MAX),
		/** Setting one on a decided appeal opens it again. */
		status: z.enum(["new", "reviewing"]),
	})
	.partial();
export type BanAppealUpdateInput = z.infer<typeof banAppealUpdateSchema>;

/** POST /api/admin/ban-appeals/:number/replies: an answer the player reads. */
export const banAppealStaffReplySchema = z.object({
	message: z.string().trim().min(1).max(BAN_APPEAL_TEXT_MAX),
});

/** POST /api/admin/ban-appeals/:number/notes: only staff read it. */
export const banAppealNoteCreateSchema = z.object({
	text: z.string().trim().min(1).max(BAN_APPEAL_NOTE_MAX),
});

export const BAN_APPEAL_OUTCOMES = ["accepted", "shortened", "denied"] as const;
export type BanAppealOutcome = (typeof BAN_APPEAL_OUTCOMES)[number];

/** POST /api/admin/ban-appeals/:number/decide. */
export const banAppealDecideSchema = z
	.object({
		/** Shorten: the ban ends this many minutes from now. */
		endsInMinutes: z
			.number()
			.int()
			.min(1)
			.max(BAN_APPEAL_SHORTEN_MAX_MINUTES)
			.optional(),
		/** Root accepting over a running vote: was the ban a false one? */
		falseBan: z.boolean().optional(),
		outcome: z.enum(BAN_APPEAL_OUTCOMES),
		/** For the staff log; the player never sees it. */
		reason: z
			.string()
			.trim()
			.min(BAN_APPEAL_REASON_MIN)
			.max(BAN_APPEAL_REASON_MAX),
	})
	.refine((v) => v.outcome !== "shortened" || v.endsInMinutes !== undefined, {
		message: "Say when the shortened ban ends",
		path: ["endsInMinutes"],
	});
export type BanAppealDecideInput = z.infer<typeof banAppealDecideSchema>;

export const banAppealDecideResponse = z.object({
	appeal: adminBanAppealDetailSchema,
	/** True: a staff vote was opened first, nothing is decided yet. */
	pending: z.boolean(),
});
export type BanAppealDecideResponse = z.infer<typeof banAppealDecideResponse>;
