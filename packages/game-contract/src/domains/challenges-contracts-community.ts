// challenges-contracts: the weekly community goal, as a server loads it and as
// its in-game page shows it (#198).
// The bootstrap section `community` already holds what progress needs (name,
// goal, total, law module), and goes to every server every 5 minutes. What only
// the page shows is read when a player opens it: `GET /challenges/community`.
import { z } from "zod";

import { UnixSeconds } from "../common";
import { LawFilterSchema } from "../law";

/** The server section `community` (./challenges-contracts.ts). */
export const CommunityServerSectionSchema = z.object({
	week: z
		.object({
			expiresAt: UnixSeconds,
			filter: LawFilterSchema,
			goal: z.number().int().min(1),
			id: z.string(),
			module: z.string(),
			name: z.string(),
			number: z.number().int(),
			/**
			 * Only when the goal is met and the week goes on in Overtime (#1970):
			 * `progress` minus `from` are the points of Overtime. A stage's `points`
			 * count from there too.
			 */
			overtime: z
				.object({
					from: z.number().int().min(0),
					stages: z.array(
						z.object({ points: z.number().int().min(1), reward: z.string() })
					),
				})
				.optional(),
			progress: z.number().int().min(0),
		})
		.nullable(),
});
export type CommunityServerSection = z.infer<
	typeof CommunityServerSectionSchema
>;

/** Players named on the page: one line each, in a menu of 512 bytes. */
export const COMMUNITY_PAGE_TOP = 5;

export const CommunityPageSchema = z.object({
	/** `null` when no community goal runs. */
	week: z
		.object({
			/** The same id as `week.id` of the bootstrap section `community`. */
			id: z.string(),
			/** What helping pays once the goal is met, one short line each. */
			rewards: z.array(z.string()),
			/**
			 * The top helpers, best first, as the website names them. Accounts staff
			 * left out of the seasons are not in it.
			 */
			top: z
				.array(
					z.object({
						name: z.string(),
						points: z.number().int().min(1),
						rank: z.number().int().min(1),
					})
				)
				.max(COMMUNITY_PAGE_TOP),
		})
		.nullable(),
});
export type CommunityPage = z.infer<typeof CommunityPageSchema>;
