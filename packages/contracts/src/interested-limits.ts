// Numbers, names and targets of "Interested" (#1922) without zod: the notice
// and the lobby read them on every page (./interested.ts has the shapes).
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
/** Longest string a target can be. */
export const INTERESTED_TARGET_MAX = "mission:/".length + 2 * PLACE_NAME_MAX;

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
	if (key.length > INTERESTED_TARGET_MAX) {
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
