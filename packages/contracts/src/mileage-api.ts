// What /api/mileage answers (#326). Apart from ./mileage, so the wallet on
// every page needs neither the schemas nor the catalogue of looks.
import { z } from "zod";

export const MILEAGE_ENTRY_KINDS = ["day", "anniversary", "reward"] as const;

const mileageRewardViewSchema = z.object({
	cost: z.number().int(),
	itemId: z.string(),
	/** True when the player has the look, from Mileage or any other way. */
	owned: z.boolean(),
});

/** GET /api/mileage */
export const mileageSummarySchema = z.object({
	/** The anniversary that can be earned now, else the next one. Null: no join date. */
	anniversary: z
		.object({
			day: z.string(),
			/** True while a day played earns it. */
			open: z.boolean(),
			points: z.number().int(),
			years: z.number().int(),
		})
		.nullable(),
	balance: z.number().int(),
	/** Points earned and spent in all. */
	earned: z.number().int(),
	rewards: z.array(mileageRewardViewSchema),
	spent: z.number().int(),
	/** The current UTC day. */
	today: z.object({
		/** Whole minutes played today, away time left out. */
		minutes: z.number().int(),
		/** True once today's points are on the balance. */
		paid: z.boolean(),
	}),
});
export type MileageSummary = z.infer<typeof mileageSummarySchema>;

export const mileageEntrySchema = z.object({
	balanceAfter: z.number().int(),
	createdAt: z.string(),
	/** The UTC day played, or of the anniversary. */
	day: z.string().nullable(),
	delta: z.number().int(),
	id: z.string(),
	itemId: z.string().nullable(),
	kind: z.enum(MILEAGE_ENTRY_KINDS),
	years: z.number().int().nullable(),
});
export type MileageEntryView = z.infer<typeof mileageEntrySchema>;

/** GET /api/mileage/entries */
export const mileageEntriesSchema = z.object({
	items: z.array(mileageEntrySchema),
	nextCursor: z.string().nullable(),
});
export type MileageEntries = z.infer<typeof mileageEntriesSchema>;

/** POST /api/mileage/rewards/:itemId/claim */
export const mileageClaimSchema = z.object({
	balance: z.number().int(),
	cost: z.number().int(),
	itemId: z.string(),
	/** True when this request had claimed the look before. */
	replayed: z.boolean(),
});
export type MileageClaim = z.infer<typeof mileageClaimSchema>;
