/**
 * How far an account has read each chat channel (titantf/titan#2155). A
 * browser keeps its own marks and answers from them at once; the account's
 * marks carry what was read on one device to the others.
 */
import { z } from "zod";

import { channelSchema } from "./chat";
import { CHAT_READS_MAX } from "./chat-limits";

/** `PUT /api/chat/reads`: read up to `readAt` in each of these channels. */
export const chatReadsBodySchema = z.object({
	reads: z
		.array(z.object({ channel: channelSchema, readAt: z.iso.datetime() }))
		.min(1)
		.max(CHAT_READS_MAX),
});
export type ChatReadsBody = z.infer<typeof chatReadsBodySchema>;
