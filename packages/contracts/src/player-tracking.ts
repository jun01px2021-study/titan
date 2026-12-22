// What a player tracks on the in-game side panel (#748), as the website
// reads and changes it (`/api/progression/tracking`). The game reads the same
// list as the `tracking` section. At most `max` (4) items: the side panel is
// a KeyHintText of 255 bytes. Untracked items still count progress.
import { z } from "zod";

import { HubRewardSchema } from "./contracts-hub";

export const TRACKED_ITEM_KINDS = [
	"contract",
	"quest",
	"challenge",
	"team",
] as const;
export const TrackedItemKindSchema = z.enum(TRACKED_ITEM_KINDS);
export type TrackedItemKind = z.infer<typeof TrackedItemKindSchema>;

export const TrackedItemRefSchema = z.object({
	/** Run id, player quest id, user challenge id, or "team". */
	id: z.string().min(1).max(32),
	kind: TrackedItemKindSchema,
});
export type TrackedItemRef = z.infer<typeof TrackedItemRefSchema>;

export const TrackedItemSchema = TrackedItemRefSchema.extend({
	/** Unix ms when it runs out; null: no time limit. */
	expiresAt: z.number().int().nullable(),
	goal: z.number().int().min(0),
	/** Page to open it on. */
	href: z.string(),
	name: z.string(),
	progress: z.number().int().min(0),
	rewards: z.array(HubRewardSchema),
});
export type TrackedItem = z.infer<typeof TrackedItemSchema>;

export const PlayerTrackingSchema = z.object({
	/** A newly taken contract is tracked (when there is room). */
	autoTrack: z.boolean(),
	/** Open tracked items in the player's order. */
	items: z.array(TrackedItemSchema),
	max: z.number().int().min(1),
});
export type PlayerTracking = z.infer<typeof PlayerTrackingSchema>;

/** `PUT /api/progression/tracking/:kind/:id`. */
export const trackBodySchema = z.object({ tracked: z.boolean() });
/** `PUT /api/progression/tracking/order`: the same items in a new order. */
export const trackOrderBodySchema = z.object({
	items: z.array(TrackedItemRefSchema).max(16),
});
/** `PATCH /api/progression/tracking`. */
export const trackPrefsBodySchema = z.object({ autoTrack: z.boolean() });

/** Words shown under an untracked item, on the site and in game. */
export const UNTRACKED_NOTE =
	"Not tracked: still counts, hidden from the side panel.";
