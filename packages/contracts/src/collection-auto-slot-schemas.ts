/**
 * Schemas of Auto slot (#1772, zod). The plain types live in
 * `./collection-auto-slot` so client code can import them without pulling zod
 * in; a type test below keeps the two in step.
 */
import { z } from "zod";

import {
	AUTO_SLOT_KEEP_MAX,
	AUTO_SLOT_LEFT,
	AUTO_SLOT_NEVER,
	type AutoSlotPreview,
	type AutoSlotRules,
	type AutoSlotSkipped,
} from "./collection-auto-slot";
import { itemCopyDefSchema } from "./inventory-schemas";

export const autoSlotRulesSchema = z.object({
	moreThan: z.number().int().min(0).max(AUTO_SLOT_KEEP_MAX),
	never: z.array(z.enum(AUTO_SLOT_NEVER)).max(AUTO_SLOT_NEVER.length),
});

/** `GET /api/inventory/collection/auto-slot/preview`. */
export const autoSlotPreviewSchema = z.object({
	copies: z.array(
		z.object({
			id: z.string(),
			item: itemCopyDefSchema,
			owned: z.number().int(),
			sections: z.array(z.string()),
			xp: z.number().int(),
		})
	),
	left: z.array(
		z.object({ count: z.number().int(), reason: z.enum(AUTO_SLOT_LEFT) })
	),
	sections: z.array(
		z.object({
			key: z.string(),
			missing: z.number().int(),
			title: z.string(),
		})
	),
});

export const autoSlotSkippedSchema = z.object({
	item: z.object({
		image: z.string(),
		itemId: z.string(),
		name: z.string(),
		quality: z.string(),
	}),
	reason: z.string(),
});

// Compile-time check: the schemas describe exactly the exported types.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
export const AUTO_SLOT_SCHEMAS_MATCH_TYPES: [
	Same<z.infer<typeof autoSlotRulesSchema>, AutoSlotRules>,
	Same<z.infer<typeof autoSlotPreviewSchema>, AutoSlotPreview>,
	Same<z.infer<typeof autoSlotSkippedSchema>, AutoSlotSkipped>,
] = [true, true, true];
