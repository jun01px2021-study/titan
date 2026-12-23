// The after-the-write hook of the role titles (#945, ./role-sync.ts): a role
// change calls `syncRoleTitlesSoon` once its main write is done. Light on
// purpose (role-sync.ts and the item gateway load on first use), so the
// commerce, core role and GitHub code can import it without a cycle.
import type { mongoose } from "@hype/db";
import { ambientSession } from "@hype/db/lib/tx";

import { logEvent } from "../../lib/request-log";

type Id = string | mongoose.Types.ObjectId;

/** Run in the background; tests await this to see the sync finish. */
let pending: Promise<void> = Promise.resolve();

/** Resolves once every sync started so far has finished (tests). */
export const roleTitleSyncsSettled = (): Promise<void> => pending;

function startSync(userId: Id): void {
	const run = import("./role-sync")
		.then(async ({ syncRoleTitlesOf }) => {
			await syncRoleTitlesOf(userId);
			const { refreshShownLevel } = await import("./level-refresh");
			await refreshShownLevel(userId);
		})
		.catch((error: unknown) => {
			logEvent(
				"warn",
				{ action: "titles.role_sync_failed", userId: String(userId) },
				error
			);
		});
	pending = pending.then(() => run);
}

/**
 * Sync `userId`'s role titles in the background, never throwing. Inside a
 * transaction (`session` or the ambient one) it waits until the session
 * ends, so it reads what was committed; the 15-minute job catches anything
 * missed.
 */
export function syncRoleTitlesSoon(
	userId: Id | null | undefined,
	session?: mongoose.ClientSession | null
): void {
	if (!userId) {
		return;
	}
	const tx = session?.inTransaction() ? session : ambientSession();
	if (tx) {
		tx.once("ended", () => startSync(userId));
		return;
	}
	startSync(userId);
}
