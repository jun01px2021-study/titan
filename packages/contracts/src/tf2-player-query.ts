// What a person types to find a player, read without zod, for client bundles
// (`./tf2-steam` re-exports it).
import { isSteamId64 } from "./tf2-shared/steam-id64";

/** Longest text read; a profile link with a long path still fits. */
export const PLAYER_QUERY_MAX = 200;
/** Longest titan.tf username or profile key looked up. */
const TITAN_NAME_MAX = 64;
/** What Steam allows in a custom profile URL. */
const VANITY_NAME = /^[\w-]{2,32}$/;
const PROFILE_LINK =
	/^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(id|profiles)\/([^/?#]+)(?:[/?#].*)?$/i;

/** What a person typed, read without asking anyone. */
export type PlayerQueryRef =
	/** A SteamID64, bare or in a steamcommunity.com/profiles/ link. */
	| { fromLink: boolean; kind: "steam-id"; steamId: string }
	/** The custom name of a steamcommunity.com/id/ link. */
	| { kind: "vanity"; vanity: string }
	/**
	 * Bare text: a titan.tf username first, then (when Steam could have such a
	 * custom profile name) a Steam profile name.
	 */
	| { kind: "name"; name: string; vanity: string | null };

function steamIdRef(value: string, fromLink: boolean): PlayerQueryRef | null {
	return isSteamId64(value)
		? { fromLink, kind: "steam-id", steamId: value }
		: null;
}

/**
 * Reads what a person typed into the player search: a SteamID64, a
 * steamcommunity.com profile link (/profiles/<SteamID64> or /id/<name>, with
 * or without https:// and a trailing path), or a name. A link is only read as
 * text, never opened; a link to any other site is null, and so is anything
 * that is none of these.
 */
export function parsePlayerQuery(input: string): PlayerQueryRef | null {
	const text = input.trim();
	if (text.length === 0 || text.length > PLAYER_QUERY_MAX) {
		return null;
	}
	const link = PROFILE_LINK.exec(text);
	if (link) {
		const [, kind = "", value = ""] = link;
		if (kind.toLowerCase() === "profiles") {
			return steamIdRef(value, true);
		}
		return VANITY_NAME.test(value) ? { kind: "vanity", vanity: value } : null;
	}
	if (text.includes("/") || text.length > TITAN_NAME_MAX) {
		return null;
	}
	return (
		steamIdRef(text, false) ?? {
			kind: "name",
			name: text,
			vanity: VANITY_NAME.test(text) ? text : null,
		}
	);
}
