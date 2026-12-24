/**
 * Challenge cards (#111): the limits of player-made challenges and the schemas
 * of the staff list `/api/challenge-cards/admin`. Players make, play and rate
 * cards in the game (packages/game-contract challenges-contracts-cards.ts).
 */
import { z } from "zod";

export const CARD_LIMITS = {
	/** Cards a player can play at once. */
	active: 3,
	/** Cards a player can make in 24 hours; deleted ones count too. */
	createdPerDay: 10,
	maxStars: 5,
	nameMax: 32,
	nameMin: 3,
	/** Open cards one player can have. */
	open: 5,
	/** Most cards one list of the in-game browser holds. */
	page: 50,
	searchMax: 40,
	searchMin: 2,
	/** Trending counts the first starts of this many days. */
	trendingDays: 7,
} as const;

/**
 * `open` is in the browser; `deleted` was taken back by its maker (players on
 * it may finish); `removed` was removed by staff (it stops for everyone).
 */
export const CARD_STATUSES = ["open", "deleted", "removed"] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];

export const CARD_ADMIN_TABS = ["open", "removed"] as const;
export type CardAdminTab = (typeof CARD_ADMIN_TABS)[number];

/** GET /api/challenge-cards/admin */
export const cardAdminQuerySchema = z.object({
	cursor: z.string().max(200).optional(),
	tab: z.enum(CARD_ADMIN_TABS).default("open"),
});
export type CardAdminQuery = z.infer<typeof cardAdminQuerySchema>;

export const cardIdParamSchema = z.object({
	id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid id"),
});

export const cardAdminItemSchema = z.object({
	author: z.object({
		avatar: z.string(),
		name: z.string(),
		steamId: z.string(),
	}),
	completions: z.number(),
	createdAt: z.string(),
	goal: z.number(),
	id: z.string(),
	name: z.string(),
	/** The objective's name, like "Headshot damage". */
	objective: z.string(),
	plays: z.number(),
	/** Average stars, 0 without a rating. */
	rating: z.number(),
	ratings: z.number(),
	removedAt: z.string().nullable(),
	removedReason: z.string(),
	status: z.enum(CARD_STATUSES),
});
export type CardAdminItem = z.infer<typeof cardAdminItemSchema>;

export const cardAdminListSchema = z.object({
	items: z.array(cardAdminItemSchema),
	nextCursor: z.string().nullable(),
});
export type CardAdminList = z.infer<typeof cardAdminListSchema>;

/** POST /api/challenge-cards/admin/:id/remove */
export const cardRemovedSchema = z.object({
	id: z.string(),
	status: z.literal("removed"),
});
export type CardRemoved = z.infer<typeof cardRemovedSchema>;
