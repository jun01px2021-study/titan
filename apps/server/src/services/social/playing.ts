// `Me.playing` (#758): the game server a signed-in player is on right now,
// for the launcher's "Playing on" line. Read from the game session's status
// the same way the profile's presence panel reads it.

import type { MePlaying } from "@hype/contracts/core";
import { presenceOf } from "./profiles";

/** The server from `presenceOf`, null when not in a game. */
export function playingOf(
	p: Parameters<typeof presenceOf>[0]
): MePlaying | null {
	const presence = presenceOf(p);
	return presence.state === "playing"
		? {
				address: presence.serverIp,
				country: presence.country,
				server: presence.server,
			}
		: null;
}
