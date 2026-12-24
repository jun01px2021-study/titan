// Coloured gems (#184): requests and answers of /api/commerce/coloured-gems.
// The rules themselves are in ./coloured-gem-rules.
import { z } from "zod";

import { COLOURED_GEM_CHANGE_MAX, GEM_COLOURS } from "./coloured-gem-rules";

export const gemColourSchema = z.enum(GEM_COLOURS);

const colouredGemBalanceSchema = z.object({
	balance: z.number().int(),
	colour: gemColourSchema,
	/** Earned today (UTC); a change of colour does not count. */
	earnedToday: z.number().int(),
});

/** GET /coloured-gems: the player's four colours and which looks they own. */
export const colouredGemSummarySchema = z.object({
	colours: z.array(colouredGemBalanceSchema),
	/** Ids of the looks coloured gems buy that the player owns already. */
	owned: z.array(z.string()),
	/** When the daily limits start again: the next midnight UTC. */
	resetsAt: z.iso.datetime(),
});
export type ColouredGemSummary = z.infer<typeof colouredGemSummarySchema>;

/** POST /coloured-gems/change: `amount` gems of `to`, paid in gems of `from`. */
export const colouredGemChangeInputSchema = z
	.object({
		amount: z.number().int().min(1).max(COLOURED_GEM_CHANGE_MAX),
		from: gemColourSchema,
		to: gemColourSchema,
	})
	.refine(({ from, to }) => from !== to, {
		message: "Pick two different colours.",
		path: ["to"],
	});
export type ColouredGemChangeInput = z.infer<
	typeof colouredGemChangeInputSchema
>;

export const colouredGemChangeResponse = z.object({
	/** Gems of `from` left. */
	fromBalance: z.number().int(),
	got: z.number().int(),
	spent: z.number().int(),
	/** Gems of `to` after the change. */
	toBalance: z.number().int(),
});
export type ColouredGemChange = z.infer<typeof colouredGemChangeResponse>;

/** POST /coloured-gems/spend: one look, at the price the player was shown. */
export const colouredGemSpendInputSchema = z.object({
	itemId: z.string().min(1).max(64),
	price: z.number().int().min(1),
});
export type ColouredGemSpendInput = z.infer<typeof colouredGemSpendInputSchema>;

export const colouredGemSpendResponse = z.object({
	/** Gems of this colour left. */
	balance: z.number().int(),
	colour: gemColourSchema,
	itemId: z.string(),
	price: z.number().int(),
});
export type ColouredGemSpend = z.infer<typeof colouredGemSpendResponse>;
