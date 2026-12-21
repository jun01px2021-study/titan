/**
 * Lottery participants wire contract (`GET /api/casino/lottery/:id/participants`,
 * titantf/titan#1227), shared by the API server and the web client. Money
 * fields (`amount`, `pot`) are integer cents; dates are ISO strings. Players
 * are shown like the item history shows them (`HistoryPlayer`): a private
 * profile or inventory is "A private player" to everyone but its owner and
 * staff.
 */
import { z } from "zod";

import { historyPlayerSchema } from "./item-history";

/** Most players one participants list returns (the rest are counted in `total`). */
export const LOTTERY_PARTICIPANTS_MAX = 200;

/** One player in a lottery round, as `GET /api/casino/lottery/:id/participants` lists them. */
export const lotteryParticipantSchema = z.object({
	/** Value (cents) of the items the player put in the pot. */
	amount: z.number().int(),
	/** Items the player put in the pot. */
	items: z.number().int(),
	/** The signed-in viewer's own row. */
	mine: z.boolean(),
	/** "A private player" (no name, avatar or link) unless it is the viewer or staff. */
	player: historyPlayerSchema,
	/** Place in the round, 1 for the most put in. */
	rank: z.number().int(),
	/** Tickets bought (one lucky coin each). */
	tickets: z.number().int(),
	/** True for the player who holds the winning ticket. */
	winner: z.boolean(),
});
export type LotteryParticipant = z.infer<typeof lotteryParticipantSchema>;

/**
 * `GET /api/casino/lottery/:id/participants`: who is in a lottery round, the
 * most put in first (item value, then tickets), and for a drawn round its
 * winner and prize (the pot and its items).
 */
export const lotteryParticipantsSchema = z.object({
	items: z.array(lotteryParticipantSchema),
	lottery: z.object({
		endedAt: z.string().nullable(),
		id: z.string(),
		itemCount: z.number().int(),
		number: z.number().int(),
		/** The pot in cents; the prize once drawn. */
		pot: z.number().int(),
		/** Drawn with no tickets: the pot moved on to the next round. */
		rolledOver: z.boolean(),
		status: z.enum(["open", "drawn"]),
		ticketCount: z.number().int(),
		winningTicket: z.number().int().nullable(),
	}),
	/** How many players are in the round (`items` holds the top LOTTERY_PARTICIPANTS_MAX). */
	total: z.number().int(),
	/** The drawn round's winner; null while open or when nobody played. */
	winner: historyPlayerSchema.nullable(),
});
export type LotteryParticipants = z.infer<typeof lotteryParticipantsSchema>;
