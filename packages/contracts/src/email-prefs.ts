// The email preferences as the API takes them; the switches and their words are
// in email-topics.ts, which has no zod.
import { z } from "zod";

import { EMAIL_TOPICS } from "./email-topics";

export * from "./email-topics";

/** `PATCH /api/core/settings/email/categories`: every field optional. */
export const updateEmailPrefsSchema = z
	.object({
		account: z.boolean(),
		digest: z.boolean(),
		news: z.boolean(),
		recap: z.boolean(),
		topics: z.partialRecord(z.enum(EMAIL_TOPICS), z.boolean()),
	})
	.partial();
export type UpdateEmailPrefsRequest = z.infer<typeof updateEmailPrefsSchema>;
