// The server queue (#510): which party a player queues with. The party board
// keeps no member list, so it is the leader's own open party, else the newest
// open party the player was invited to (#494). Members only go together while
// they queue for the same servers (./rules.ts), so an invite moves nobody.
import { LfgPartyModel, type mongoose, NotificationModel } from "@hype/db";

import { LFG_VISIBLE_MS } from "../../chat/format";
import { PARTY_INVITE_TYPE } from "../../chat/lfg-invites";

type ObjectId = mongoose.Types.ObjectId;

/** More invites than this in six hours: the newest are looked at. */
const MAX_INVITES = 10;

export interface QueueParty {
	id: ObjectId;
	/** SteamID64 of the leader. */
	leader: string;
}

export async function partyOf(
	userId: ObjectId,
	now: Date
): Promise<QueueParty | null> {
	const open = { $gt: new Date(now.getTime() - LFG_VISIBLE_MS) };
	const own = await LfgPartyModel.findOne({ createdAt: open, leaderId: userId })
		.sort({ _id: -1, createdAt: -1 })
		.select("steamId")
		.lean();
	if (own) {
		return { id: own._id, leader: own.steamId };
	}
	const invites = await NotificationModel.find({
		createdAt: open,
		recipientId: userId,
		type: PARTY_INVITE_TYPE,
	})
		.sort({ createdAt: -1 })
		.limit(MAX_INVITES)
		.select("payload")
		.lean<{ payload?: { partyId?: string } }[]>();
	const ids = invites.flatMap(({ payload }) => payload?.partyId ?? []);
	const parties = await LfgPartyModel.find({
		_id: { $in: ids },
		createdAt: open,
	})
		.select("steamId")
		.lean();
	const byId = new Map(parties.map((party) => [String(party._id), party]));
	const newest = ids.map((id) => byId.get(id)).find(Boolean);
	return newest ? { id: newest._id, leader: newest.steamId } : null;
}
