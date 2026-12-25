// Domain contract: server-admin, a player calls staff with `!calladmin` or
// `!call` (titantf/titan#1875).
//
//   POST /server/staff-call   titan-admin (call.sp)
//
// A post, not an outbox event: the player has to read what really became of
// the call, and a call that arrives an hour later helps nobody. The API keeps
// it as a player report and posts it in the staff tickets channel as the
// titan.tf bot. Official servers only.
import { z } from "zod";

import { cleanString, SteamId64 } from "../common";

/** A player waits this long after a call. The plugin has the same number (call.sp). */
export const STAFF_CALL_WAIT_SECONDS = 180;
/** One alert per player who is called for, server and this long. */
export const STAFF_CALL_TARGET_SECONDS = 600;

export const STAFF_CALL_REASON_MIN = 3;
export const STAFF_CALL_REASON_MAX = 200;

const PlayerName = cleanString(64);

export const StaffCallBody = z
	.object({
		callerName: PlayerName,
		callerSteamId: SteamId64,
		map: cleanString(128),
		/** The reason picked in the menu, or the player's own words. */
		reason: cleanString(STAFF_CALL_REASON_MAX).refine(
			(s) => s.length >= STAFF_CALL_REASON_MIN,
			{ message: "reason is too short" }
		),
		targetName: PlayerName,
		targetSteamId: SteamId64,
	})
	.strict()
	.refine((b) => b.callerSteamId !== b.targetSteamId, {
		message: "a player can not call staff for themselves",
		path: ["targetSteamId"],
	});
export type StaffCallBody = z.infer<typeof StaffCallBody>;

/**
 * - `sent`: the alert is in the staff channel on Discord;
 * - `queued`: Discord did not take the alert yet, the feed queue tries again;
 * - `failed`: the call is kept as a report, but Discord did not confirm the alert;
 * - `duplicate`: staff already have a call about this player from this server;
 * - `wait`: the caller called a moment ago; again in `waitSeconds`.
 */
export const STAFF_CALL_RESULTS = [
	"sent",
	"queued",
	"failed",
	"duplicate",
	"wait",
] as const;
export type StaffCallResult = (typeof STAFF_CALL_RESULTS)[number];

export const StaffCallResponse = z.object({
	/** The player report the call is kept as; null for `duplicate` and `wait`. */
	report: z.number().int().positive().nullable(),
	result: z.enum(STAFF_CALL_RESULTS),
	/** Seconds until the caller may call again; 0: now. */
	waitSeconds: z.number().int().min(0),
});
export type StaffCallResponse = z.infer<typeof StaffCallResponse>;
