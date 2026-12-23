// Domain contract: server-admin, the console lines of a game server
// (titantf/titan#1748).
//
//   POST /server/console   game/server/console-feed.py on the server's host
//
// The feed follows the game server's journal on its own machine and only
// calls out, so no port is opened and the game server itself does nothing
// extra. It caps its lines per second; the API caps what it keeps.
import { z } from "zod";

import { Uuid } from "../common";

/** Lines in one batch, and characters of one line. */
export const CONSOLE_BATCH_LINES = 200;
export const CONSOLE_BATCH_LINE_MAX = 1000;

export const ServerConsoleBody = z
	.object({
		/** The same id again is the same batch, stored once. */
		batchId: Uuid,
		/** Lines the feed left out since the last batch: too many at once. */
		dropped: z.number().int().min(0).max(1_000_000_000).default(0),
		lines: z
			.array(
				z
					.object({
						/** The line as the server printed it. */
						s: z.string().max(CONSOLE_BATCH_LINE_MAX),
						/** When it was printed (ms since 1970). */
						t: z.number().int().min(0).max(4_102_444_800_000),
					})
					.strict()
			)
			.max(CONSOLE_BATCH_LINES),
	})
	.strict();
export type ServerConsoleBody = z.infer<typeof ServerConsoleBody>;

export const ServerConsoleResponse = z.object({
	/** How long to collect lines before the next batch: short while staff watch. */
	nextMs: z.number().int().positive(),
	ok: z.literal(true),
});
export type ServerConsoleResponse = z.infer<typeof ServerConsoleResponse>;
