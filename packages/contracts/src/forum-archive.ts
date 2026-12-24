// The age rule of the forum archive (#451): staff choose after how many days
// without a reply a thread is archived on its own.
import { z } from "zod";

import { staffReasonSchema } from "./admin";

export const FORUM_ARCHIVE = {
	/** Applies until staff save another number. */
	defaultDays: 90,
	maxDays: 3650,
} as const;

/** GET and PUT /api/forum/staff/settings. 0 days turns the rule off. */
export const forumSettingsSchema = z.object({
	archiveDays: z.number().int().min(0).max(FORUM_ARCHIVE.maxDays),
});
export type ForumSettings = z.infer<typeof forumSettingsSchema>;
export const forumSettingsInputSchema = forumSettingsSchema.extend({
	reason: staffReasonSchema.shape.reason,
});
export type ForumSettingsInput = z.infer<typeof forumSettingsInputSchema>;
export const forumSettingsResponseSchema = forumSettingsSchema.extend({
	updatedAt: z.string().nullable(),
});
export type ForumSettingsResponse = z.infer<typeof forumSettingsResponseSchema>;
