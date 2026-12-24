/**
 * Why a player left a server, on the leave lines in chat (titantf/titan#1569).
 * Free of imports: the server, the website and the launcher all read it.
 */
export const LEAVE_REASONS = {
	afk: "kicked for being AFK",
	banned: "banned",
	closed: "game closed",
	full: "server full",
	kicked: "kicked",
	lost: "lost connection",
	map: "missing map or files",
	quit: "quit",
} as const;

export type LeaveReason = keyof typeof LEAVE_REASONS;

/** " (lost connection)" behind a leave line; empty when nobody knows why. */
export function leaveReasonText(reason: string | null | undefined): string {
	return reason && Object.hasOwn(LEAVE_REASONS, reason)
		? ` (${LEAVE_REASONS[reason as LeaveReason]})`
		: "";
}

/**
 * What the engine or a plugin said when the player went, first match wins.
 * "<player name> timed out" comes first: a name can hold any other words.
 */
const RAW_REASONS: readonly [RegExp, LeaveReason][] = [
	[/ timed out\.?$/i, "lost"],
	[/^(?:lost connection|connection (?:lost|timed out))/i, "lost"],
	[/^disconnect by user\.?$/i, "quit"],
	// Steam took the ticket back: the game was closed or crashed, no telling.
	[/^client left game\b/i, "closed"],
	[/^(?:you are|this connection is) banned\b/i, "banned"],
	[/^(?:#tf_idle|(?:you were )?kicked for being (?:afk|idle)\b)/i, "afk"],
	[
		/^(?:server is full\b|the last (?:\d+ )?slots? (?:is|are) reserved\b)/i,
		"full",
	],
	[/^(?:map is missing\b|missing map\b|client's map differs\b)/i, "map"],
	[/^(?:you (?:were|have been) )?kicked\b/i, "kicked"],
	[
		/^(?:you kicked yourself\b|\[stac\]|this is a staff test server\b)/i,
		"kicked",
	],
];

/** The plain reason behind a raw one, which is never shown itself. */
export function leaveReasonOf(raw: string): LeaveReason | undefined {
	const text = raw.trim();
	return RAW_REASONS.find(([pattern]) => pattern.test(text))?.[1];
}
