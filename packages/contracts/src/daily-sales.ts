/**
 * Daily shop sales: the settings staff edit and the limits both the admin form
 * and the API enforce. Percentages are whole percent on the wire (25 = 25% off).
 */
import { z } from "zod";

import { shopItemSchema } from "./commerce";
import { ITEM_QUALITIES } from "./items";

export const DAILY_SALE_LIMITS = {
	/** Items on sale per day. */
	count: { max: 24, min: 1 },
	/** Discount range; every discount is a multiple of `step`. */
	percent: { max: 75, min: 5, step: 5 },
} as const;

const percentSchema = z
	.number()
	.int()
	.min(DAILY_SALE_LIMITS.percent.min)
	.max(DAILY_SALE_LIMITS.percent.max)
	.multipleOf(DAILY_SALE_LIMITS.percent.step);

/** PUT /api/commerce/admin/daily-sales/settings (root). */
export const dailySaleSettingsSchema = z
	.object({
		count: z
			.number()
			.int()
			.min(DAILY_SALE_LIMITS.count.min)
			.max(DAILY_SALE_LIMITS.count.max),
		enabled: z.boolean(),
		excludedQualities: z
			.array(z.enum(ITEM_QUALITIES))
			.max(ITEM_QUALITIES.length),
		/** Shop categories; the server checks them against its category list. */
		excludedTypes: z.array(z.string().trim().min(1).max(48)).max(64),
		maxPercent: percentSchema,
		minPercent: percentSchema,
	})
	.strict()
	.refine((s) => s.minPercent <= s.maxPercent, {
		message: "The smallest discount cannot be larger than the largest",
		path: ["minPercent"],
	});
export type DailySaleSettings = z.infer<typeof dailySaleSettingsSchema>;

/** Used until staff save their own: six items a day, 10% to 25% off. */
export const DAILY_SALE_DEFAULTS: DailySaleSettings = {
	count: 6,
	enabled: true,
	excludedQualities: [],
	excludedTypes: [],
	maxPercent: 25,
	minPercent: 10,
};

/** GET /api/commerce/shop/daily-sales. */
export const dailySalesSchema = z.object({
	/** UTC calendar day, `YYYY-MM-DD`. */
	day: z.string(),
	/** When the deals change: the start of the next UTC day. */
	endsAt: z.string(),
	/** Today's deals, the largest discount first; empty while deals are off. */
	items: z.array(shopItemSchema),
	/** The server's clock, for the time left. */
	now: z.string(),
});
export type DailySales = z.infer<typeof dailySalesSchema>;

/** GET /api/commerce/admin/daily-sales, and the answer of its actions. */
export const dailySalesAdminSchema = z.object({
	/** Shop categories staff can leave out. */
	categories: z.array(z.string()),
	/** The last days, newest first. */
	history: z.array(
		z.object({
			day: z.string(),
			ended: z.boolean(),
			picks: z.array(
				z.object({
					id: z.string(),
					name: z.string(),
					percent: z.number().int(),
					quality: z.string(),
				})
			),
			rolls: z.number().int(),
		})
	),
	settings: dailySaleSettingsSchema,
	today: dailySalesSchema,
});
export type DailySalesAdmin = z.infer<typeof dailySalesAdminSchema>;
