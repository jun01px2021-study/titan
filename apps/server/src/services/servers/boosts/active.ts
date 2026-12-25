// Which server boosts count (titantf/titan#429): the member's Titan+ is active
// now and the server is listed. Nothing is written when Titan+ ends or a
// server is hidden, so a boost sleeps and wakes by itself.
import {
	boostXpEndsAt,
	SERVER_BOOST_XP_HOURS,
} from "@hype/contracts/server-boosts-rules";
import {
	GameServerModel,
	type mongoose,
	ProfileModel,
	ServerBoostModel,
} from "@hype/db";

import { LISTED_SERVERS } from "../servers-live";

type ObjectId = mongoose.Types.ObjectId;

export interface CountingBoost {
	id: string;
	placedAt: Date;
	serverId: string;
	userId: string;
}

/**
 * Boosts on `serverIds` whose member has Titan+ at `now`, newest first. The
 * caller passes listed servers. `since`: only boosts placed after it.
 * One query at a time: the game API calls it inside a transaction.
 */
export async function countingBoosts(
	serverIds: readonly ObjectId[],
	now: Date,
	since?: Date
): Promise<CountingBoost[]> {
	if (serverIds.length === 0) {
		return [];
	}
	const rows = await ServerBoostModel.find({
		serverId: { $in: [...serverIds] },
		...(since ? { placedAt: { $gt: since } } : {}),
	})
		.select({ placedAt: 1, serverId: 1, userId: 1 })
		.sort({ placedAt: -1, _id: -1 })
		.lean();
	if (rows.length === 0) {
		return [];
	}
	const members = await ProfileModel.find({
		plusUntil: { $gt: now },
		userId: { $in: rows.map((row) => row.userId) },
	})
		.select({ userId: 1 })
		.lean();
	const awake = new Set(members.map((member) => String(member.userId)));
	return rows
		.filter((row) => awake.has(String(row.userId)))
		.map((row) => ({
			id: String(row._id),
			placedAt: row.placedAt,
			serverId: String(row.serverId),
			userId: String(row.userId),
		}));
}

/**
 * The +20% XP of a boosted server for the boost engine
 * (services/game/economy/boosts.ts): when it ends, null without one.
 */
export async function serverBoostXp(
	serverId: ObjectId,
	now: Date
): Promise<{ endsAt: number } | null> {
	const since = new Date(now.getTime() - SERVER_BOOST_XP_HOURS * 3_600_000);
	const boosts = await countingBoosts([serverId], now, since);
	const end = boostXpEndsAt(
		boosts.map((boost) => boost.placedAt),
		now
	);
	if (!end) {
		return null;
	}
	const listed = await GameServerModel.exists({
		_id: serverId,
		...LISTED_SERVERS,
	});
	return listed ? { endsAt: end.getTime() } : null;
}
