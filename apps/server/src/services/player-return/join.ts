// What a join's row in server_connects gets after the join (#2091): whether
// the player had the launcher, and how the loading ended. Written after the
// session event is committed, so a miss leaves "not recorded" and never holds
// up a game server's events.
import { type mongoose, ServerConnectModel } from "@hype/db";

import { hasLauncher } from "../core/launcher-sign-in";

const DAY_MS = 86_400_000;

/** Saves whether the player had the launcher when they joined. */
export async function noteLauncher(
	joinId: unknown,
	userId: string | mongoose.Types.ObjectId,
	at: Date
): Promise<void> {
	await ServerConnectModel.updateOne(
		{ _id: joinId },
		{ $set: { launcher: await hasLauncher(userId, at) } }
	);
}

export interface SessionLoading {
	endedAt: Date;
	/** Missing: the game server could not tell, or its plugin is older. */
	entered?: boolean | undefined;
	loadSeconds?: number | undefined;
	sessionId: string;
	sessionSeconds: number;
	steamId: string;
}

/** Saves on the join whether the player got into the game, and after how long. */
export async function noteLoading(loading: SessionLoading): Promise<void> {
	const { endedAt, entered, loadSeconds, sessionId, steamId } = loading;
	if (entered === undefined) {
		return;
	}
	await ServerConnectModel.updateOne(
		{
			// Only bounds the search; the session id picks the row.
			createdAt: {
				$gte: new Date(
					endedAt.getTime() - loading.sessionSeconds * 1000 - DAY_MS
				),
			},
			sessionId,
			steamId,
		},
		{
			$set: {
				entered,
				...(entered && loadSeconds !== undefined ? { loadSeconds } : {}),
			},
		}
	);
}
