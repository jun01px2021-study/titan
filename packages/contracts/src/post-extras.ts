/**
 * What an activity post can carry besides its text: a poll (#354), a paid
 * highlight (#345) and awards (#172, forum threads take them too). Limits and
 * prices live in ./polls, ./social-limits and ./awards (zod-free, for client
 * components).
 */
import { z } from "zod";

import { AWARD_IDS, type AwardCount, type AwardId } from "./awards";

/** The poll of a post or a forum thread (`PollView` in ./forum). */
export const pollViewSchema = z.object({
	createdAt: z.string(),
	expired: z.boolean(),
	expiresAt: z.string().nullable(),
	id: z.string(),
	length: z.number(),
	myVote: z.string().nullable(),
	options: z.array(
		z.object({ id: z.string(), name: z.string(), votes: z.number() })
	),
	question: z.string(),
	resultsHidden: z.literal(true).optional(),
	totalVotes: z.number(),
});

/** The price the player agreed to; another price is refused. */
export const highlightBodySchema = z.object({
	gems: z.number().int().min(1),
});

export const highlightResponseSchema = z.object({
	highlightedUntil: z.string(),
});
export type HighlightResponse = z.infer<typeof highlightResponseSchema>;

export const highlightRemovedSchema = z.object({
	highlighted: z.literal(false),
});

const awardIdSchema = z.enum(AWARD_IDS);

/** An award and the price the player agreed to; another price is refused. */
export const awardBodySchema = z.object({
	award: awardIdSchema,
	gems: z.number().int().min(1),
});
export type AwardBody = z.infer<typeof awardBodySchema>;

/** All awards of the post or thread, the new one included. */
export const awardsResponseSchema = z.object({
	awards: z.array(
		z.object({ award: awardIdSchema, count: z.number().int().min(1) })
	),
});
export interface AwardsResponse {
	awards: AwardCount[];
}

/** One page of who gave awards, newest first; `player`: the site's card. */
export const awardGiversPageSchema = z.object({
	items: z.array(
		z.object({
			award: awardIdSchema,
			givenAt: z.string(),
			id: z.string(),
			player: z.looseObject({ name: z.string(), steamId: z.string() }),
		})
	),
	nextCursor: z.string().nullable(),
});

export interface AwardGiver<Player> {
	award: AwardId;
	givenAt: string;
	id: string;
	player: Player;
}

export interface AwardGiversPage<Player> {
	items: AwardGiver<Player>[];
	nextCursor: string | null;
}
