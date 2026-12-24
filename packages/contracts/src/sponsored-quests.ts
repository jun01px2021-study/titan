// Sponsored quests (titantf/titan#174): a player with a live sponsored server,
// or a creator, pays for a daily contract. The whole reward is held up front,
// staff approve each one, and what is left goes back. Limits, inputs and
// answers of /api/sponsored-quests.
import { z } from "zod";

import { dailyTaskSchema } from "./daily-contracts";
import { questSponsorSchema } from "./quest-sponsor";

export * from "./quest-sponsor";

export const SPONSORED_QUEST_LIMITS = {
	/** What one sponsor can pay in on one day (UTC). */
	dailyFundedMaxCents: 2_000_000,
	durationMaxDays: 14,
	durationMinDays: 1,
	/** Hours a player has to finish it once they hold it. */
	holdHours: 48,
	/** Waiting and live ones of one sponsor together. */
	maxOpenPerSponsor: 2,
	/** Paid quests of one sponsor for one player in `payoutWindowDays`. */
	payoutsPerPlayer: 3,
	payoutWindowDays: 7,
	poolMaxCents: 1_000_000,
	/** A proposal nobody looked at goes back after this time. */
	reviewTimeoutHours: 72,
	rewardMaxCents: 100_000,
	rewardMinCents: 100,
	slotsMax: 100,
	slotsMin: 1,
	sponsorMinAccountDays: 14,
	sponsorMinLevel: 10,
	textMax: 100,
} as const;
const L = SPONSORED_QUEST_LIMITS;

export const SPONSORED_QUEST_STATUSES = [
	"pending",
	"live",
	"ended",
	"cancelled",
	"rejected",
	"taken_down",
] as const;
export type SponsoredQuestStatus = (typeof SPONSORED_QUEST_STATUSES)[number];

export const SPONSORED_QUEST_KINDS = ["server", "creator"] as const;
export type SponsoredQuestKind = (typeof SPONSORED_QUEST_KINDS)[number];

/** The tabs of the staff page. */
export const SPONSORED_QUEST_QUEUES = ["pending", "live", "ended"] as const;
export type SponsoredQuestQueue = (typeof SPONSORED_QUEST_QUEUES)[number];

/** The credits held for a quest: the reward for every place. */
export const sponsoredQuestPool = (rewardCents: number, slots: number) =>
	rewardCents * slots;

const objectIdString = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

/* --------------------------------- inputs ---------------------------------- */

export const sponsoredQuestTargetSchema = z.discriminatedUnion("kind", [
	z.strictObject({ kind: z.literal("server"), serverId: objectIdString }),
	z.strictObject({ kind: z.literal("creator") }),
]);
export type SponsoredQuestTarget = z.infer<typeof sponsoredQuestTargetSchema>;

export const sponsoredQuestCreateSchema = z.strictObject({
	/** The text players see. Empty: written from the objective. */
	description: z.string().trim().max(L.textMax).default(""),
	durationDays: z.number().int().min(L.durationMinDays).max(L.durationMaxDays),
	goal: z.number().int().min(1),
	rewardCents: z.number().int().min(L.rewardMinCents).max(L.rewardMaxCents),
	slots: z.number().int().min(L.slotsMin).max(L.slotsMax),
	/** Who players see as the sponsor. */
	target: sponsoredQuestTargetSchema,
	task: dailyTaskSchema,
});
export type SponsoredQuestCreateInput = z.infer<
	typeof sponsoredQuestCreateSchema
>;

export const sponsoredQuestIdParamSchema = z.object({ id: objectIdString });

export const sponsoredQuestQueueQuerySchema = z.object({
	page: z.coerce.number().int().min(1).max(10_000).default(1),
	q: z.string().trim().max(100).default(""),
	tab: z.enum(SPONSORED_QUEST_QUEUES).default("pending"),
});
export type SponsoredQuestQueueQuery = z.infer<
	typeof sponsoredQuestQueueQuerySchema
>;

/* --------------------------------- answers --------------------------------- */

const cents = z.number().int().min(0);
const iso = z.string();

export const sponsoredQuestSummarySchema = z.object({
	closedAt: iso.nullable(),
	/** Players who finished it and were paid. */
	completions: z.number().int().min(0),
	createdAt: iso,
	description: z.string(),
	durationDays: z.number().int(),
	endsAt: iso.nullable(),
	/** Credits still held for it. */
	escrowCents: cents,
	goal: z.number().int(),
	/** Players who have it now and can still finish it. */
	held: z.number().int().min(0),
	id: z.string(),
	kind: z.enum(SPONSORED_QUEST_KINDS),
	/** The objective in the site's own words, whatever the sponsor wrote. */
	objective: z.string(),
	paidCents: cents,
	/** The player who pays. */
	player: z.object({ name: z.string(), steamId: z.string() }),
	poolCents: cents,
	publishedAt: iso.nullable(),
	refundedCents: cents,
	review: z
		.object({
			reason: z.string(),
			reviewedAt: iso,
			reviewer: z.string(),
		})
		.nullable(),
	rewardCents: cents,
	slots: z.number().int(),
	sponsor: questSponsorSchema,
	status: z.enum(SPONSORED_QUEST_STATUSES),
});
export type SponsoredQuestSummary = z.infer<typeof sponsoredQuestSummarySchema>;

export const sponsoredQuestTargetOptionSchema = z.object({
	href: z.string(),
	/** The server's id; empty for the creator page. */
	id: z.string(),
	kind: z.enum(SPONSORED_QUEST_KINDS),
	name: z.string(),
});
export type SponsoredQuestTargetOption = z.infer<
	typeof sponsoredQuestTargetOptionSchema
>;

export const sponsoredQuestOptionsSchema = z.object({
	balanceCents: z.number().int(),
	/** Waiting and live quests of this sponsor now. */
	open: z.number().int().min(0),
	/** Why they cannot sponsor a quest now. Empty: they can. */
	reasons: z.array(z.string()),
	/** What they can sponsor as: their live sponsored servers, their creator page. */
	targets: z.array(sponsoredQuestTargetOptionSchema),
});
export type SponsoredQuestOptions = z.infer<typeof sponsoredQuestOptionsSchema>;

export const sponsoredQuestMineSchema = z.object({
	items: z.array(sponsoredQuestSummarySchema),
});
export type SponsoredQuestMine = z.infer<typeof sponsoredQuestMineSchema>;

export const sponsoredQuestCreateResultSchema = z.object({
	balanceCents: z.number().int(),
	quest: sponsoredQuestSummarySchema,
});
export type SponsoredQuestCreateResult = z.infer<
	typeof sponsoredQuestCreateResultSchema
>;

export const sponsoredQuestActionResultSchema = z.object({
	quest: sponsoredQuestSummarySchema,
	/** Credits that went back to the sponsor with this action. */
	refundedCents: cents,
});
export type SponsoredQuestActionResult = z.infer<
	typeof sponsoredQuestActionResultSchema
>;

export const sponsoredQuestQueuePageSchema = z.object({
	counts: z.object({
		ended: z.number().int().min(0),
		live: z.number().int().min(0),
		pending: z.number().int().min(0),
	}),
	items: z.array(sponsoredQuestSummarySchema),
	page: z.number().int().min(1),
	pages: z.number().int().min(1),
	total: z.number().int().min(0),
});
export type SponsoredQuestQueuePage = z.infer<
	typeof sponsoredQuestQueuePageSchema
>;
