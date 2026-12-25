// The after-the-write hook of the medal items (#226, #769, ./items.ts): when
// a player's level crosses a medal's mark (core/career-xp.ts, seasons/xp.ts)
// or a row that can earn a medal is written (jobs/stream/medal-routes.ts),
// `syncMedalsSoon` gives them the medal in the background, marked new. Light
// on purpose (items.ts loads on first use), so the XP code can import it
// without a cycle. The queue itself is core/sync-queue.ts.
//
// Off until the server's boot calls `startMedalSync`: scripts and other test
// suites hand out no medals by the way.
import { syncQueue } from "../core/sync-queue";

const queue = syncQueue(
	"medals.sync_failed",
	async () => (await import("./items")).syncMedalItems
);

export const medalSyncOn = queue.on;

/** Give medals as they are earned from now on (server boot, tests). */
export const startMedalSync = queue.start;

/** Stop, and forget who was waiting (tests). */
export const stopMedalSync = queue.stop;

/** Resolves once every sync asked for so far has finished (tests). */
export const medalSyncsSettled = queue.settled;

/**
 * Give `userId` the medals they earned, in the background, never throwing.
 * Inside a transaction (`session` or the ambient one) it waits until the
 * session ends, so it reads what was committed. The daily catch-up job
 * (./catch-up.ts) and the player's own inventory read cover anything missed.
 */
export const syncMedalsSoon = queue.soon;
