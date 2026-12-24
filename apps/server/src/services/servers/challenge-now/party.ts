// "Challenge now" (#1894): the player's party. The party board keeps no member
// list (../queue/party.ts), so its people are the leader and everybody the
// leader invited. They are told where to go once the server is ready.
import { LfgPartyModel, type mongoose, NotificationModel } from "@hype/db";

import { PARTY_INVITE_TYPE } from "../../chat/lfg-invites";
import { notify } from "../../core/notifications";

type ObjectId = mongoose.Types.ObjectId;

/** Seats kept at most: a full MvM team. */
export const PARTY_MAX = 6;
/** Website, bell and push: with the party invites' switch (push/prefs.ts). */
export const CHALLENGE_NOTICE_TYPE = "servers.challenge";
const READ_MS = 3000;

/** Everybody in the party but the player. */
export async function partyMembers(
	partyId: ObjectId,
	userId: ObjectId
): Promise<ObjectId[]> {
	const party = await LfgPartyModel.findById(partyId)
		.select("createdAt leaderId")
		.lean();
	if (!party) {
		return [];
	}
	const invites = await NotificationModel.find({
		createdAt: { $gte: party.createdAt },
		"payload.partyId": String(partyId),
		type: PARTY_INVITE_TYPE,
	})
		.select("recipientId")
		.limit(PARTY_MAX * 2)
		.maxTimeMS(READ_MS)
		.lean();
	const people = new Map(
		[party.leaderId, ...invites.map((one) => one.recipientId)].map((id) => [
			String(id),
			id,
		])
	);
	people.delete(String(userId));
	return [...people.values()].slice(0, PARTY_MAX - 1);
}

/** Tells the rest of the party which server is ready. */
export async function tellParty(
	{
		partyId,
		title,
		userId,
	}: { partyId: ObjectId; title: string; userId: ObjectId },
	server: { id: string; name: string }
): Promise<void> {
	const members = await partyMembers(partyId, userId);
	await Promise.all(
		members.map((recipientId) =>
			notify({
				category: "activity",
				href: `/servers/${server.id}`,
				message: `${title} is on at ${server.name}. Join your party there.`,
				recipientId,
				senderId: userId,
				title: "Your party's server is ready",
				type: CHALLENGE_NOTICE_TYPE,
			})
		)
	);
}
