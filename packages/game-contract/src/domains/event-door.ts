// The door of an event server (#385), players-chat domain
// (docs/game/ARCHITECTURE.md §15.2): for the first minutes of a photo session
// only players who signed up, and staff, can join its server.
import { z } from "zod";

/**
 * `GET /events/door`: the next time this server lets only signed-up players
 * in, or null. Times are unix seconds.
 */
export const EventDoorResponse = z.object({
	door: z
		.object({
			from: z.number().int(),
			until: z.number().int(),
		})
		.nullable(),
});
export type EventDoorResponse = z.infer<typeof EventDoorResponse>;

/** `GET /events/door/:steamId64`: may this player join now? */
export const EventDoorPlayerResponse = z.object({ allowed: z.boolean() });
export type EventDoorPlayerResponse = z.infer<typeof EventDoorPlayerResponse>;
