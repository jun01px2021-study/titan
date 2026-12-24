// The public read API for registered apps (#539), version 1: /api/v1.
// Other people's programs read these shapes. Add fields freely; never remove
// or change one here, that is what a /api/v2 is for.
import { z } from "zod";

export const publicServerSchema = z.object({
	/** Host and port, as TF2's `connect` takes it. */
	address: z.string(),
	/** Bots in the game, not counted in `players`. */
	bots: z.number().int(),
	id: z.string(),
	/** Map file name, "" when the server is not online. */
	map: z.string(),
	name: z.string(),
	/** Password protected right now. */
	locked: z.boolean(),
	players: z.number().int(),
	region: z.string(),
	slots: z.number().int(),
	/** `unknown`: Titan's own status check has not reached any server lately. */
	status: z.enum(["online", "offline", "unknown"]),
});
export type PublicServer = z.infer<typeof publicServerSchema>;

export const publicServerListSchema = z.object({
	servers: z.array(publicServerSchema),
	updatedAt: z.string(),
});
export type PublicServerList = z.infer<typeof publicServerListSchema>;

export const publicPlayerSchema = z.object({
	avatar: z.string(),
	/** ISO 3166 two-letter code; null when unknown or the profile is private. */
	country: z.string().nullable(),
	/** First day on Titan; null when unknown or the profile is private. */
	joinedAt: z.string().nullable(),
	level: z.number().int(),
	name: z.string(),
	/** The player keeps their profile private: only name, avatar and level. */
	private: z.boolean(),
	steamId: z.string(),
	url: z.string(),
});
export type PublicPlayer = z.infer<typeof publicPlayerSchema>;
