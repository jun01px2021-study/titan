// "Interested" (titantf/titan#1922): a player says they would play on a
// server, in a playlist or on an MvM mission if enough others would. Everyone
// sees how many are interested. At `INTERESTED_NEEDED` players all of them get
// one notice with a Join button.
//
// GET  /api/servers/interested?target=       -> InterestedState (public)
// POST /api/servers/interested               { target } -> InterestedState
// POST /api/servers/interested/leave         { target } -> InterestedState
// GET  /api/servers/interested/join?target=  -> InterestedJoin (where to go now)
import { z } from "zod";

import { flairLoadoutSchema } from "./flair";
import {
	INTERESTED_PEOPLE_MAX,
	INTERESTED_TARGET_MAX,
	parseInterested,
} from "./interested-limits";

export * from "./interested-limits";

export const interestedInputSchema = z.object({
	target: z
		.string()
		.max(INTERESTED_TARGET_MAX)
		.refine((key) => parseInterested(key) !== null, "Unknown target"),
});
export type InterestedInput = z.infer<typeof interestedInputSchema>;

export const interestedPersonSchema = z.object({
	avatar: z.string(),
	flair: flairLoadoutSchema.nullable(),
	name: z.string(),
	steamId: z.string(),
});
export type InterestedPerson = z.infer<typeof interestedPersonSchema>;

export const interestedStateSchema = z.object({
	/** False while no server of ours can run it: there is nothing to press. */
	available: z.boolean(),
	/** Everybody who is interested now, private profiles included. */
	count: z.number().int().nonnegative(),
	/** How many of `count` have a private profile: they are never named. */
	hidden: z.number().int().nonnegative(),
	/** Whether the player asking is one of them. */
	mine: z.boolean(),
	/** Public profiles alone, who came first first. */
	people: z.array(interestedPersonSchema).max(INTERESTED_PEOPLE_MAX),
	target: z.string(),
	/** The name of the server, playlist or mission; "" when not available. */
	title: z.string(),
	/** ISO time the player's own interest ends; null when `mine` is false. */
	until: z.string().nullable(),
});
export type InterestedState = z.infer<typeof interestedStateSchema>;

export const interestedJoinSchema = z.object({
	/** steam://connect link for `ready`, else "". */
	connectUrl: z.string(),
	/** The server of `ready`, else "". */
	server: z.string(),
	/**
	 * ready: go to `server`. starting: another interested player asked for a
	 * server with this mission. start: no server runs the mission, "Challenge
	 * now" gets one. full: every server is full. none: nothing to join, or the
	 * player is on it already.
	 */
	state: z.enum(["ready", "starting", "start", "full", "none"]),
	/** The name of the server, playlist or mission; "" for `none`. */
	title: z.string(),
});
export type InterestedJoin = z.infer<typeof interestedJoinSchema>;
