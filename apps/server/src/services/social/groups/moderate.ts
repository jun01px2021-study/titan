// Removing a message and silencing a guild member (#1964).
import { canKickRank, type GuildRank } from "@hype/contracts/guilds-limits";
import {
	GroupChatMemberModel,
	GroupMessageModel,
	GuildMemberModel,
	type mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { SocialError } from "../errors";
import { userBySteamId } from "../follows";
import {
	guildMemberState,
	messageNotFound,
	notAllowed,
	openChat,
} from "./access";
import { removalRule, visibleTo } from "./shown";
import { signalMembers } from "./signals";

type ObjectId = mongoose.Types.ObjectId;

/** Removes a message for everyone. Its place in the chat stays. */
export async function removeMessage(
	viewerId: ObjectId,
	ref: string,
	messageId: string
): Promise<void> {
	const chat = await openChat(viewerId, ref);
	const message = await GroupMessageModel.findOne(
		{ ...visibleTo(chat, []), _id: messageId, removedAt: null },
		{ senderId: 1 }
	).lean<{ _id: ObjectId; senderId: ObjectId }>();
	if (!message) {
		throw messageNotFound();
	}
	const mayRemove = await removalRule(chat, viewerId, [message.senderId]);
	if (!mayRemove(message.senderId)) {
		throw notAllowed("You cannot remove this message.");
	}
	await withTransaction(async (session) => {
		const { modifiedCount } = await GroupMessageModel.updateOne(
			{ _id: message._id, removedAt: null },
			{ $set: { removedAt: new Date(), removedById: viewerId } },
			{ session }
		);
		if (modifiedCount > 0) {
			await signalMembers(chat, session);
		}
	});
}

/**
 * Stops a guild member from writing in the guild chat, or lets them again.
 * The ranks are those of kicking: officers over members, the owner over all.
 */
export async function silenceMember(
	viewerId: ObjectId,
	ref: string,
	steamId: string,
	silenced: boolean
): Promise<void> {
	const chat = await openChat(viewerId, ref);
	if (chat.kind !== "guild") {
		throw notAllowed("Players can only be silenced in a guild chat.");
	}
	const { userId } = await userBySteamId(steamId);
	const member = await GuildMemberModel.findOne(
		{ guildId: chat._id, userId },
		{ joinedAt: 1, rank: 1, userId: 1 }
	).lean<{ joinedAt: Date; rank: GuildRank; userId: ObjectId }>();
	if (!member) {
		throw new SocialError(
			404,
			"PLAYER_NOT_FOUND",
			"That player is not in your guild."
		);
	}
	if (userId.equals(viewerId) || !canKickRank(chat.rank, member.rank)) {
		throw notAllowed("You cannot silence this player.");
	}
	await guildMemberState(chat._id, member);
	await withTransaction(async (session) => {
		await GroupChatMemberModel.updateOne(
			{ chatId: chat._id, userId },
			{ $set: { silencedAt: silenced ? new Date() : null } },
			{ session }
		);
		await signalMembers(chat, session);
	});
}
