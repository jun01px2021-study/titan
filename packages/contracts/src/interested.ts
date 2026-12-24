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
import { PLACE_NAME_MAX } from "./law-fit";
import { seedingTarget } from "./servers-limits";

/**
 * Everybody gets the notice at this many players: what a server needs to
 * start a game, the same number the server queue waits for.
 */
export const INTERESTED_NEEDED = seedingTarget("");
/** Interest ends by itself after this many minutes. */
export const INTERESTED_MINUTES = 60;
export const INTERESTED_MS = INTERESTED_MINUTES * 60_000;
/** A player can be interested in this many things at once. */
export const INTERESTED_MAX = 10;
/** Most players the list names; the rest are only counted. */
export const INTERESTED_PEOPLE_MAX = 50;

/** The notification everybody gets. */
export const INTERESTED_NOTICE = "servers.interested";
/** The query parameter of its link: the target to join. */
export const INTERESTED_JOIN_PARAM = "join";

export type InterestedTarget =
	/** `map` and `mission` (popfile name without ".pop"), lower case. */
	| { kind: "mission"; map: string; mission: string }
	/** `playlist` is a `playlistKey` (./playlists.ts). */
	| { kind: "mode"; playlist: string }
	| { kind: "server"; serverId: string };

const SERVER = /^server:([0-9a-f]{24})$/;
const MODE = /^mode:([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const MISSION = /^mission:([a-z0-9_][a-z0-9_.-]*)\/([a-z0-9_][a-z0-9_.-]*)$/;
const TARGET_MAX = "mission:/".length + 2 * PLACE_NAME_MAX;

/** One string per target: "server:<id>", "mode:mvm-x1000", "mission:<map>/<mission>". */
export function interestedKey(target: InterestedTarget): string {
	if (target.kind === "server") {
		return `server:${target.serverId}`;
	}
	return target.kind === "mode"
		? `mode:${target.playlist}`
		: `mission:${target.map}/${target.mission}`.toLowerCase();
}

/** What a target's string means, or null when it is none. */
export function parseInterested(key: string): InterestedTarget | null {
	if (key.length > TARGET_MAX) {
		return null;
	}
	const serverId = SERVER.exec(key)?.[1];
	if (serverId) {
		return { kind: "server", serverId };
	}
	const playlist = MODE.exec(key)?.[1];
	if (playlist) {
		return { kind: "mode", playlist };
	}
	const [, map, mission] = MISSION.exec(key) ?? [];
	return map && mission ? { kind: "mission", map, mission } : null;
}

export const interestedInputSchema = z.object({
	target: z
		.string()
		.max(TARGET_MAX)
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
