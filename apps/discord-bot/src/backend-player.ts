// A player as the backend describes one, shared by /rank (backend.ts) and
// /profile (backend-game.ts).
import { z } from "zod";

export const playerSchema = z.object({
	avatar: z.string().nullable(),
	country: z.object({ code: z.string(), name: z.string() }).nullable(),
	deaths: z.number(),
	kdr: z.number(),
	kills: z.number(),
	level: z.number(),
	name: z.string(),
	private: z.boolean(),
	rank: z.object({
		country: z.number().nullable(),
		overall: z.number(),
		// nullish: an older backend does not send it yet.
		region: z.object({ name: z.string(), rank: z.number() }).nullish(),
		total: z.number(),
	}),
	/** Rebirths so far; no name shows them (#1916). Absent without one. */
	rebirths: z.number().optional(),
	score: z.number(),
	steamId: z.string().regex(/^\d{17}$/),
});
export type PlayerCard = z.infer<typeof playerSchema>;

/** Whom a lookup is about: a name, or the player behind a Discord account. */
export type Wanted = { query: string } | { discordId: string; self: boolean };
