// The map a player's challenge list is built for (titantf/titan#812). The
// game starts a game session per map and asks for the snapshot again once
// it is applied, so the list can favour the tasks of the map being played:
// the snapshot reads the player's open session on the calling server, a
// counter the session it was sent in. "" when there is none.
import { GamePresenceModel, type mongoose } from "@hype/db";

import type { EventCtx } from "../core/registry";

async function presenceMap(
	where: {
		endedAt?: null;
		installId?: string;
		serverId?: mongoose.Types.ObjectId;
		sessionId?: string;
		steamId?: string;
	},
	session?: mongoose.ClientSession
): Promise<string> {
	const found = await GamePresenceModel.findOne(
		where,
		{ map: 1 },
		session ? { session } : {}
	)
		.sort({ startedAt: -1 })
		.lean<{ map?: string | null }>();
	return found?.map ?? "";
}

/** The map of the player's open session on this server (snapshot). */
export const snapshotMap = (
	serverId: mongoose.Types.ObjectId,
	steamId: string
): Promise<string> => presenceMap({ endedAt: null, serverId, steamId });

/** The map of the session a counter event was sent in. */
export const counterMap = (ctx: EventCtx): Promise<string> =>
	ctx.sessionId
		? presenceMap(
				{ installId: ctx.install.installId, sessionId: ctx.sessionId },
				ctx.session
			)
		: Promise.resolve("");
