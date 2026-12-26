// Going out of a group (#1964): leaving, being removed by the owner, and
// leaving them all when an account is deleted. Everything a player could
// reach is gone in the same transaction, and the live update of it is the
// last one they get.
import {
	GroupChatMemberModel,
	GroupChatModel,
	GroupInviteModel,
	MediaUploadModel,
	type mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { SocialError } from "../errors";
import { userBySteamId } from "../follows";
import { chatNotFound, notAllowed, openGroup } from "./access";
import { clearChatBells, clearInviteBell } from "./bells";
import { deleteChatRows } from "./guild-hooks";
import { signalMembers } from "./signals";

type ObjectId = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/**
 * Takes a player out. Null: they were not in. Else who had an open invite that
 * went with the group, as the last one out takes it along.
 */
async function takeOut(
	chatId: ObjectId,
	userId: ObjectId,
	byId: ObjectId,
	session: Session
): Promise<ObjectId[] | null> {
	const { deletedCount } = await GroupChatMemberModel.deleteOne(
		{ chatId, kind: "group", userId },
		{ session }
	);
	if (deletedCount === 0) {
		return null;
	}
	const chat = await GroupChatModel.findOneAndUpdate(
		{ _id: chatId },
		{ $inc: { memberCount: -1 } },
		{ returnDocument: "after", session }
	).lean<{ ownerId?: ObjectId | null }>();
	const next = await GroupChatMemberModel.findOne(
		{ chatId, kind: "group" },
		{ userId: 1 },
		{ session }
	)
		.sort({ joinedAt: 1, _id: 1 })
		.lean<{ userId: ObjectId }>();
	if (!next) {
		const invited = await GroupInviteModel.find(
			{ chatId, state: "open" },
			{ userId: 1 },
			{ session }
		).lean<{ userId: ObjectId }[]>();
		await deleteChatRows(chatId, session);
		// Nobody is left, but open invites to it just went too.
		const asked = invited.map((row) => row.userId);
		await signalMembers({ _id: chatId, kind: "group" }, session, [
			userId,
			...asked,
		]);
		return asked;
	}
	if (chat?.ownerId?.equals(userId)) {
		await GroupChatModel.updateOne(
			{ _id: chatId },
			{ $set: { ownerId: next.userId } },
			{ session }
		);
	}
	// Kept so that the owner has to ask before they are in again.
	await GroupInviteModel.updateOne(
		{ chatId, userId },
		{ $set: { at: new Date(), byId, state: "left" } },
		{ session, upsert: true }
	);
	await signalMembers({ _id: chatId, kind: "group" }, session, [userId]);
	return [];
}

const clearInviteBells = (chatId: ObjectId, asked: readonly ObjectId[]) =>
	Promise.all(asked.map((userId) => clearInviteBell(chatId, userId)));

export async function leaveGroup(
	viewerId: ObjectId,
	ref: string
): Promise<void> {
	const chat = await openGroup(viewerId, ref);
	const asked = await withTransaction(async (session) => {
		const invited = await takeOut(chat._id, viewerId, viewerId, session);
		if (!invited) {
			throw chatNotFound();
		}
		return invited;
	});
	await clearChatBells(chat, viewerId);
	await clearInviteBells(chat._id, asked);
}

/** The owner removes a player, or takes an open invite back. */
export async function removePlayer(
	viewerId: ObjectId,
	ref: string,
	steamId: string
): Promise<void> {
	const chat = await openGroup(viewerId, ref);
	if (chat.rank !== "owner") {
		throw notAllowed("Only the owner of a group can remove players.");
	}
	const { userId } = await userBySteamId(steamId);
	if (userId.equals(viewerId)) {
		throw notAllowed("Leave the group instead of removing yourself.");
	}
	await withTransaction(async (session) => {
		const owns = await GroupChatModel.exists({
			_id: chat._id,
			ownerId: viewerId,
		}).session(session);
		if (!owns) {
			throw chatNotFound();
		}
		if (await takeOut(chat._id, userId, viewerId, session)) {
			return;
		}
		// Kept like after leaving: the next time they are asked again.
		const { matchedCount } = await GroupInviteModel.updateOne(
			{ chatId: chat._id, state: "open", userId },
			{ $set: { at: new Date(), byId: viewerId, state: "left" } },
			{ session }
		);
		if (matchedCount === 0) {
			throw new SocialError(
				404,
				"PLAYER_NOT_FOUND",
				"That player is not in this group."
			);
		}
		await signalMembers(chat, session, [userId]);
	});
	await clearChatBells(chat, userId);
	await clearInviteBell(chat._id, userId);
}

/**
 * Takes a player whose account is being deleted out of every group, so each
 * has an owner and none is left empty. A group picture from their uploads
 * goes with them.
 */
export async function leaveAllGroups(userId: ObjectId): Promise<void> {
	const mine = await GroupChatMemberModel.find(
		{ kind: "group", userId },
		{ chatId: 1 }
	).lean<{ chatId: ObjectId }[]>();
	for (const { chatId } of mine) {
		// biome-ignore lint/performance/noAwaitInLoops: each group is its own transaction
		const asked = await withTransaction(async (session) => {
			const invited = await takeOut(chatId, userId, userId, session);
			const chat = await GroupChatModel.findById(
				chatId,
				{ pictureId: 1 },
				{ session }
			).lean<{ pictureId?: ObjectId | null }>();
			const theirs =
				chat?.pictureId &&
				(await MediaUploadModel.exists({
					_id: chat.pictureId,
					userId,
				}).session(session));
			if (theirs) {
				await GroupChatModel.updateOne(
					{ _id: chatId },
					{ $unset: { pictureId: 1, pictureUrl: 1 } },
					{ session }
				);
			}
			return invited ?? [];
		});
		await clearInviteBells(chatId, asked);
	}
}
