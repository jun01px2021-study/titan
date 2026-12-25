// How a mention of a player is written, apart from ./mentions: quoting a reply
// needs only this, not the reading of mentions of players, items and pages.
//
// Pure functions: web, native and the server import this file.

/** Longest name kept in a stored mention. */
const NAME_MAX = 64;

/** Characters a name escapes inside the link label. */
const LABEL_ESCAPE_RE = /[\\[\]*_`~<>|]/gu;
const CONTROL_RE = /[\p{Cc}\p{Cf}]+/gu;
const SPACES_RE = /\s+/gu;

/** A name as one plain line, short enough for a mention. */
export function mentionName(name: string): string {
	return name
		.replace(CONTROL_RE, "")
		.replace(SPACES_RE, " ")
		.trim()
		.slice(0, NAME_MAX);
}

/** The stored mention of a player: `@[Name](/u/<SteamID64>)`. */
export function mentionToken(name: string, steamId: string): string {
	const label = mentionName(name) || steamId;
	return `@[${label.replace(LABEL_ESCAPE_RE, "\\$&")}](/u/${steamId})`;
}
