// A worn title with the "Show level" style (#1678) names its owner's level, so
// a level that changes must reach the site's cache and the game server the
// player is on, without them doing anything.
//
// A role change says so at once (./role-sync-soon.ts). A level that is only
// counted (merged work, supported players, streams, donations) has no such
// moment: the `titles-role-sync` job (jobs/pkg-core.ts) compares what is shown
// now with what it saw the last time.
import { InventoryItemModel, mongoose, ProfileModel } from "@hype/db";

import { forgetEquippedTitle, wornTitleLevels } from "./equipped";
import { refreshGameTitles } from "./game-tag";

async function refreshTitles(userIds: string[]): Promise<void> {
	if (userIds.length === 0) {
		return;
	}
	for (const userId of userIds) {
		forgetEquippedTitle(userId);
	}
	const profiles = await ProfileModel.find(
		{ userId: { $in: userIds.map((id) => new mongoose.Types.ObjectId(id)) } },
		{ steamId: 1 }
	).lean<{ steamId?: string | null }[]>();
	await refreshGameTitles(profiles.map((profile) => profile.steamId));
}

/** After a role change of `userId`: show it when an item of theirs has a level on. */
export async function refreshShownLevel(userId: unknown): Promise<void> {
	const id = String(userId);
	const shows = await InventoryItemModel.exists({
		styles: "level",
		userId: new mongoose.Types.ObjectId(id),
	});
	if (shows) {
		await refreshTitles([id]);
	}
}

/** What the last run saw, by user id; empty before the first one. */
let seen: Map<string, number> = new Map();

/**
 * Show every level that changed since the last run, and return how many did.
 * The first run after a start shows them all once, so nothing that changed
 * while the server was down is missed.
 */
export async function refreshChangedLevels(): Promise<number> {
	const now = await wornTitleLevels();
	const changed = [...new Set([...seen.keys(), ...now.keys()])].filter(
		(userId) => seen.get(userId) !== now.get(userId)
	);
	await refreshTitles(changed);
	seen = now;
	return changed.length;
}
