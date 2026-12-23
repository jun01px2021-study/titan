// Response schema of a gift origin (#1053). In its own file, so that
// ./item-copy and ./item-history can both use it without importing each other.
import { z } from "zod";

import {
	ITEM_GIFT_KINDS,
	ITEM_GIFT_VIAS,
	type ItemGiftView,
} from "./item-origin";

/** A gift, giveaway prize or staff grant (#1053); see ./item-origin. */
export const itemGiftSchema = z.object({
	at: z.string(),
	giver: z
		.object({
			avatar: z.string(),
			name: z.string(),
			nameColor: z.string(),
			steamId: z.string().nullable(),
		})
		.nullable(),
	kind: z.enum(ITEM_GIFT_KINDS),
	via: z.enum(ITEM_GIFT_VIAS).nullable(),
}) satisfies z.ZodType<ItemGiftView>;
