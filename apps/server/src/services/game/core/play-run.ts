// Continuous play across servers (#319): what the XP supercharge counts.
//
// Each session stores the seconds the player had already played when it
// started (`GamePresence.carriedSeconds`), so a run of any length is one read:
// its time is `carriedSeconds` plus the time since the session's start. The
// time between two sessions never counts as play, and a longer break starts
// the run over.
import { GamePresenceModel, GameServerModel } from "@hype/db";

import type { ClientSession } from "./types";

/**
 * Longest break inside one run: leaving a server, loading a new map and its
 * downloads, or coming back after a crash.
 */
export const PLAY_RUN_BREAK_MS = 10 * 60_000;

/** A session the sweep closed may still go on this long (an outage). */
const SWEPT_COVER_MS = 6 * 3_600_000;

/**
 * The seconds a session that starts at `occurredAt` carries over, read before
 * the session is opened. `changed` is true when the player's last session
 * carried another number, so the game must read it again.
 *
 * Only time on official servers is carried: a community server reports its
 * own sessions, and could make up hours that would then pay on ours.
 */
export async function carriedPlay(
	input: { occurredAt: Date; sessionId: string; steamId: string },
	session: ClientSession
): Promise<{ changed: boolean; seconds: number }> {
	const last = await GamePresenceModel.findOne(
		{
			sessionId: { $ne: input.sessionId },
			startedAt: { $lte: input.occurredAt },
			steamId: input.steamId,
		},
		{
			carriedSeconds: 1,
			endedAt: 1,
			lastSeenAt: 1,
			serverId: 1,
			startedAt: 1,
		},
		{ session }
	)
		.sort({ startedAt: -1 })
		.lean();
	if (!last) {
		return { changed: false, seconds: 0 };
	}
	const before = last.carriedSeconds ?? 0;
	const start = input.occurredAt.getTime();
	// Still open: the old server has not reported the leave yet, or it crashed.
	// It counts up to the last sign of the player, never past the new start.
	const end = Math.min((last.endedAt ?? last.lastSeenAt).getTime(), start);
	let seconds = 0;
	if (start - end <= PLAY_RUN_BREAK_MS) {
		const server = await GameServerModel.findById(
			last.serverId,
			{ trust: 1 },
			{ session }
		).lean<{ trust?: string | null }>();
		if (server?.trust === "official") {
			const played = Math.max(0, end - last.startedAt.getTime());
			seconds = before + Math.floor(played / 1000);
		}
	}
	return { changed: seconds !== before, seconds };
}

/** The seconds the player's current session carries (snapshot `profile`), 0 without one. */
export async function carriedSecondsOf(
	steamId: string,
	now = new Date()
): Promise<number> {
	const current = await GamePresenceModel.findOne(
		{
			$or: [
				{ endedAt: null },
				{
					endedAt: { $gte: new Date(now.getTime() - SWEPT_COVER_MS) },
					endedBy: "sweep",
				},
			],
			steamId,
		},
		{ carriedSeconds: 1 }
	)
		.sort({ startedAt: -1 })
		.lean();
	return current?.carriedSeconds ?? 0;
}
