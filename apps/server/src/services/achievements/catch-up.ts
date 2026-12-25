// The looks at every player of Titan 3 for their achievement coins (#343,
// ./tiers.ts): the daily first look, and the quiet one of the script
// `mark-achievement-tiers`. Neither tells anybody anything.
import { eachTitan3Player } from "../medals/catch-up";
import { syncAchievementTiers, type TierLook } from "./tiers";

export interface TierCatchUpResult {
	failed: number;
	/** Coins noted. */
	marked: number;
	players: number;
}

async function lookAtEveryone(
	signal: AbortSignal,
	look: Exclude<TierLook, "live">,
	dryRun: boolean
): Promise<TierCatchUpResult> {
	let marked = 0;
	const done = await eachTitan3Player(
		signal,
		"achievements.sync_failed",
		async (userId) => {
			const synced = await syncAchievementTiers(userId, look, { dryRun });
			marked += synced.marked;
		}
	);
	return { ...done, marked };
}

/**
 * Note the coins of players nobody looked at yet, and those of a new
 * achievement. A coin of a known player that was missed stays open, so their
 * next look tells it. One read for a player who is done.
 */
export const firstLookAtTiers = (
	signal: AbortSignal
): Promise<TierCatchUpResult> => lookAtEveryone(signal, "first", false);

/** Note every coin players have now, so none of them is told later. */
export const markAllTiers = (
	signal: AbortSignal,
	{ write }: { write: boolean }
): Promise<TierCatchUpResult> => lookAtEveryone(signal, "quiet", !write);
