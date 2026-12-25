// The after-the-write hook of the achievement coins (#343, ./tiers.ts): a
// number that crosses a goal (kills, levels, hours) or a row that counts for
// a coin (jobs/stream/achievement-routes.ts) has the player looked at in the
// background, and a new coin is told. Light on purpose (tiers.ts loads on
// first use), so the game code can import it without a cycle.
//
// Off until the server's boot calls `startAchievementSync`: scripts and other
// test suites tell nobody by the way.
import { reachesGoal } from "@hype/contracts/achievements";
import type { mongoose } from "@hype/db";

import { syncQueue } from "../core/sync-queue";
import type { TierLook } from "./tiers";

const queueFor = (look: TierLook) =>
	syncQueue("achievements.sync_failed", async () => {
		const { syncAchievementTiers } = await import("./tiers");
		return (userId) => syncAchievementTiers(userId, look);
	});

const live = queueFor("live");
const first = queueFor("first");
const quiet = queueFor("quiet");
const queues = [live, first, quiet];

export const achievementSyncOn = live.on;

/** Tell new coins from now on (server boot, tests). */
export function startAchievementSync(): void {
	for (const queue of queues) {
		queue.start();
	}
}

/** Stop, and forget who was waiting (tests). */
export function stopAchievementSync(): void {
	for (const queue of queues) {
		queue.stop();
	}
}

/** Resolves once every look asked for so far has finished (tests). */
export async function achievementSyncsSettled(): Promise<void> {
	await Promise.all(queues.map((queue) => queue.settled()));
}

/** Look at `userId` after this write and tell them their new coins. */
export const syncTiersSoon = live.soon;

/** Note what `userId` already has, if nobody looked at them before. */
export const firstLookSoon = first.soon;

/** Note every coin `userId` has and tell none (rows of a backfill). */
export const markTiersSoon = quiet.soon;

/** A number of one achievement that went up. */
export interface TierStep {
	/** The achievement id. */
	achievement: string;
	after: number;
	before: number;
}

/** `syncTiersSoon`, only when one of `steps` crosses a goal. */
export function tierStepsSoon(
	userId: mongoose.Types.ObjectId | string | null | undefined,
	steps: readonly TierStep[],
	session?: mongoose.ClientSession | null
): void {
	if (
		steps.some(({ achievement, after, before }) =>
			reachesGoal(achievement, before, after)
		)
	) {
		syncTiersSoon(userId, session);
	}
}
