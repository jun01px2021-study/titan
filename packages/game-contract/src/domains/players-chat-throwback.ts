// The random old chat line of titan-chat's `!throwback` (titantf/titan#124).
import { z } from "zod";

/** Longest name and text in bytes: the line stays inside TF2's 254 byte chat line. */
export const THROWBACK_NAME_BYTES = 64;
export const THROWBACK_TEXT_BYTES = 110;

/**
 * `GET /chat/throwback`: one random old line of the global chat, printed as
 * `Throwback: "<text>" - <name>, <date>`. `line` is null when none fits.
 */
export const ChatThrowbackResponse = z.object({
	line: z
		.object({
			/** The day it was written (UTC), such as "3 Feb 2026". */
			date: z.string().max(12),
			name: z.string().max(THROWBACK_NAME_BYTES),
			text: z.string().max(THROWBACK_TEXT_BYTES),
		})
		.nullable(),
});
export type ChatThrowbackResponse = z.infer<typeof ChatThrowbackResponse>;
