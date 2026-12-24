// Bounties: the shapes of placing one, the `bounty` section and the top
// list. Re-exported by domains/casino.ts (claims: ../casino-bounty.ts).
import { z } from "zod";

import { ObjectIdString, SteamId64 } from "../../common";
import { Balance, CASINO_LIMITS } from "./shared";

/* ---------------------------------- bounties -------------------------------- */

export const BountyPlacePayload = z.object({
	amountCents: z
		.number()
		.int()
		.min(CASINO_LIMITS.bounty.min)
		.max(CASINO_LIMITS.bounty.max),
	targetSteamId: SteamId64,
});
export type BountyPlacePayload = z.infer<typeof BountyPlacePayload>;

export const BountyPlaceResult = z.object({
	amountCents: z.number().int(),
	balanceCents: Balance,
	bountyId: ObjectIdString,
	/** Open bounty total on the target after this one. */
	targetOpenCents: z.number().int(),
	targetSteamId: SteamId64,
});
export type BountyPlaceResult = z.infer<typeof BountyPlaceResult>;

/* ---------------------------------- sections -------------------------------- */

export const BountySectionSchema = z.object({
	/** Number of open bounties on the player. */
	count: z.number().int().min(0),
	/** Total open bounty reward on the player (cents). */
	openCents: z.number().int().min(0),
});
export type BountySection = z.infer<typeof BountySectionSchema>;

/* ----------------------------------- reads ---------------------------------- */

export const BountiesTopQuery = z.object({
	limit: z.coerce.number().int().min(1).max(50).default(6),
	page: z.coerce.number().int().min(0).max(10_000).default(0),
});

export const BountiesTopEntry = z.object({
	/** Unix seconds of the newest open bounty on the target. */
	lastPlacedAt: z.number().int(),
	name: z.string(),
	rank: z.number().int(),
	steamId: SteamId64,
	totalCents: z.number().int(),
});

/** `GET /bounties/top?page&limit` (legacy T_Bounties: open bounties by target, biggest first). */
export const BountiesTopPage = z.object({
	hasMore: z.boolean(),
	items: z.array(BountiesTopEntry),
	page: z.number().int(),
});
export type BountiesTopPage = z.infer<typeof BountiesTopPage>;
