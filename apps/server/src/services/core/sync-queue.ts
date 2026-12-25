// Work for one player that waits until a write has landed: "look at this
// player again". Used by the medal items (medals/sync-soon.ts) and the
// achievement coins (achievements/sync-soon.ts). One player at a time, so a
// burst (a season end) stays light on the database; a player already waiting
// is not queued twice. The work itself loads on first use, so the code that
// asks for it can import a queue without a cycle.
//
// Off until the server's boot calls `start`: scripts and other test suites do
// no such work by the way.
import type { mongoose } from "@hype/db";
import { ambientSession } from "@hype/db/lib/tx";

import { logEvent } from "../../lib/request-log";

type Id = string | mongoose.Types.ObjectId;

export interface SyncQueue {
	on: () => boolean;
	/** Resolves once everything asked for so far has finished (tests). */
	settled: () => Promise<void>;
	/**
	 * Look at `userId` in the background, never throwing. Inside a transaction
	 * (`session` or the ambient one) it waits until the session ends, so it
	 * reads what was committed.
	 */
	soon: (
		userId: Id | null | undefined,
		session?: mongoose.ClientSession | null
	) => void;
	start: () => void;
	/** Stop, and forget who was waiting (tests). */
	stop: () => void;
}

/** A queue whose failures are logged as `action`; `load` gives the work. */
export function syncQueue(
	action: string,
	load: () => Promise<(userId: string) => Promise<unknown>>
): SyncQueue {
	let on = false;
	const waiting = new Set<string>();
	let draining: Promise<void> | null = null;

	async function drain(): Promise<void> {
		try {
			const sync = await load();
			// A Set gives rows added during the loop too, so it ends when empty.
			for (const userId of waiting) {
				waiting.delete(userId);
				try {
					// biome-ignore lint/performance/noAwaitInLoops: one player at a time on purpose
					await sync(userId);
				} catch (error) {
					logEvent("warn", { action, userId }, error);
				}
			}
		} catch (error) {
			logEvent("warn", { action }, error);
		} finally {
			draining = null;
		}
	}

	function enqueue(userId: Id): void {
		if (!on) {
			return;
		}
		waiting.add(String(userId));
		draining ??= drain();
	}

	return {
		on: () => on,
		settled: () => draining ?? Promise.resolve(),
		soon: (userId, session) => {
			if (!(on && userId)) {
				return;
			}
			const tx = session?.inTransaction() ? session : ambientSession();
			if (tx) {
				tx.once("ended", () => enqueue(userId));
				return;
			}
			enqueue(userId);
		},
		start: () => {
			on = true;
		},
		stop: () => {
			on = false;
			waiting.clear();
		},
	};
}
