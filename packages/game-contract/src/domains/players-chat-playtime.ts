// Domain contract: players-chat, the `playtime:*` hot counters of
// titan-players (weekly hours, ServerPlaytime, weekly rewards, and the active
// time by mode and class behind the Maniac titles, #779).
//
// After changing this file run `bun run game:gen-docs`.
import { defineCounterPrefix } from "../registry";

/** Teams of `playtime:<team>` (seconds); `afk` is counted in addition to the team. */
export const PLAYTIME_KEYS = ["red", "blu", "spectator", "afk"] as const;
export type PlaytimeKey = (typeof PLAYTIME_KEYS)[number];

/**
 * `playtime:active:<mode>:<class>` (#779): active seconds by game mode and
 * class. `<mode>` is a mode id of configs/titan/modes, `orange` on an Orange
 * server, or `none`; `<class>` is one of TF_CLASSES.
 */
export const PLAYTIME_ACTIVE = "active";

export const playtimeCounter = defineCounterPrefix({
	cap: { burst: 30, perDay: 86_400, perMinute: 60 },
	description:
		"Seconds connected per team (`playtime:red|blu|spectator`), added by titan-players every 10 s, plus `playtime:afk` while the idle detector says AFK (a subset of the team seconds). The handler updates `ServerPlaytime` (legacy `mostactive`), the daily buckets behind `social.weeklyHours`, and grants the weekly 10/25/50 h rewards once per week. Team seconds of one flush never exceed the flushed window, and at most 24 h count per wall-clock day. `playtime:active:<mode>:<class>` counts the same seconds once more by game mode and class while the player is on RED or BLU and not AFK; it never exceeds the active team seconds of the flush and is what the Maniac titles are worked out from.",
	domain: "players-chat",
	examples: [
		"playtime:red",
		"playtime:blu",
		"playtime:spectator",
		"playtime:afk",
		"playtime:active:mvm:scout",
	],
	prefix: "playtime",
});
