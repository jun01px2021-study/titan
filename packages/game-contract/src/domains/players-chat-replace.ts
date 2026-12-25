// The words staff swap in chat (titantf/titan#177), for titan-chat/replace.sp.
// The rules come with the bootstrap, so a server keeps them while the API is
// down and has a change with its next bootstrap read.
import { z } from "zod";

import { defineServerSection } from "../registry";

/**
 * Modes and limits of `@hype/contracts/chat-replace` (this package depends on
 * zod only; a server test keeps the two equal).
 */
export const CHAT_REPLACE_SECTION = {
	modes: ["contains", "word", "exact"],
	pattern: 64,
	replacement: 128,
	rules: 200,
} as const;

export const ChatReplaceSection = z.object({
	/** Changes with the rules: the plugin logs what it loaded. */
	rev: z.string().max(32),
	rules: z
		.array(
			z.object({
				mode: z.enum(CHAT_REPLACE_SECTION.modes),
				pattern: z.string().min(1).max(CHAT_REPLACE_SECTION.pattern),
				replacement: z.string().min(1).max(CHAT_REPLACE_SECTION.replacement),
			})
		)
		.max(CHAT_REPLACE_SECTION.rules),
});
export type ChatReplaceSection = z.infer<typeof ChatReplaceSection>;

export const chatReplaceSection = defineServerSection({
	description:
		"Words staff swap in chat (#177): the rules that are on, oldest first, which is the order they run in. Plain text, capital letters ignored: `contains` swaps every place, `word` only whole words, `exact` only when it is the whole message. `titan-chat` swaps them in each public and team chat line before it is shown; what the player typed is still what the API stores.",
	domain: "players-chat",
	name: "chatReplace",
	schema: ChatReplaceSection,
});
