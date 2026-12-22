// XP earned per player per UTC day: the rollup behind the profile activity
// graph. Every place that adds XP to `Profile.score` calls `recordXpDay` in
// the same transaction, so the day rows and the score can never drift apart.
// The part earned in game is also kept on its own (`gameXp`): the Fast Learner
// title and the region races (services/titles/sources.ts) rank by it.
import { type mongoose, XpDayModel } from "@hype/db";

/** "YYYY-MM-DD" of the UTC day of `at`. */
export const xpDayKey = (at: Date) => at.toISOString().slice(0, 10);

/**
 * Where the XP came from. "game": the game reward kernel, and nothing else.
 * "other": XP that is not earned by playing (EXP packs, the collection book,
 * season rewards), which title races must not count.
 */
export type XpDaySource = "game" | "other";

/**
 * Add `xp` to the player's row of the UTC day of `at` (the server's own
 * clock, never a time sent by a game server or a browser). Nothing is written
 * for zero or negative amounts. XP from the game goes to `xp` and `gameXp` in
 * one update; all other XP goes to `xp` only.
 */
export async function recordXpDay(
	steamId: string | null | undefined,
	xp: number,
	source: XpDaySource,
	session: mongoose.ClientSession,
	at: Date = new Date()
): Promise<void> {
	if (!(steamId && Number.isSafeInteger(xp) && xp > 0)) {
		return;
	}
	await XpDayModel.updateOne(
		{ date: xpDayKey(at), steamId },
		{ $inc: source === "game" ? { gameXp: xp, xp } : { xp } },
		{ session, upsert: true }
	);
}
