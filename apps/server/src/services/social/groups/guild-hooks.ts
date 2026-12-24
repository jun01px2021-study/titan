// What a guild tells its chat (#1964). The chat asks the guild who is in on
// every request, so joining and leaving need no copy here: only the live
// update, in the transaction of the change, and the end of the chat with its
// guild. Imports nothing of the guild services, which call it.
import {
	GroupChatMemberModel,
	GroupChatModel,
	GroupInviteModel,
	GroupMessageModel,
	GroupReadModel,
	type mongoose,
} from "@hype/db";

import { signalChanged, signalMembers } from "./signals";

type ObjectId = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/** Deletes a chat and all it holds. */
export async function deleteChatRows(
	chatId: ObjectId,
	session: Session
): Promise<void> {
	await GroupMessageModel.deleteMany({ chatId }, { session });
	await GroupChatMemberModel.deleteMany({ chatId }, { session });
	await GroupInviteModel.deleteMany({ chatId }, { session });
	await GroupReadModel.deleteMany({ chatId }, { session });
	await GroupChatModel.deleteOne({ _id: chatId }, { session });
}

/** A player joined, left, was kicked or changed rank. */
export const guildChatMemberChanged = (
	guildId: ObjectId,
	userId: ObjectId,
	session: Session
): Promise<void> =>
	signalMembers({ _id: guildId, kind: "guild" }, session, [userId]);

/** The guild is gone: so is its chat, and everybody who was in hears it. */
export async function guildChatDeleted(
	guildId: ObjectId,
	members: readonly ObjectId[],
	session: Session
): Promise<void> {
	await deleteChatRows(guildId, session);
	await signalChanged(guildId, members, session);
}
