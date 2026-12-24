// Answering an invite to a group (#1964). An invite is found by the group's
// id and the signed-in player: without an open one there is nothing here.
import { GROUP_CHAT_MAX_MEMBERS } from "@hype/contracts/group-chats-limits";
import {
	GroupChatMemberModel,
	GroupChatModel,
	GroupInviteModel,
	mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { eitherBlocked } from "../block-checks";
import { chatNotFound } from "./access";
import { assertRoomForGroup, groupFull } from "./adding";
import { clearInviteBell } from "./bells";
import { signalMembers } from "./signals";

type ObjectId = mongoose.Types.ObjectId;

const groupIdOf = (ref: string): ObjectId => {
	if (ref === "guild") {
		throw chatNotFound();
	}
	return new mongoose.Types.ObjectId(ref);
};

export async function acceptInvite(
	viewerId: ObjectId,
	ref: string
): Promise<void> {
	const chatId = groupIdOf(ref);
	const mine = { chatId, state: "open", userId: viewerId } as const;
	const [invite, group] = await Promise.all([
		GroupInviteModel.exists(mine),
		GroupChatModel.findOne(
			{ _id: chatId, kind: "group" },
			{ ownerId: 1 }
		).lean<{ ownerId?: ObjectId | null }>(),
	]);
	// One of the two blocked the other since: the invite is gone.
	if (
		!(invite && group?.ownerId) ||
		(await eitherBlocked(viewerId, group.ownerId))
	) {
		throw chatNotFound();
	}
	await assertRoomForGroup(viewerId);
	await withTransaction(async (session) => {
		const { deletedCount } = await GroupInviteModel.deleteOne(mine, {
			session,
		});
		if (deletedCount === 0) {
			throw chatNotFound();
		}
		// The seat is taken on the group's own row, so two players cannot both
		// get the last one.
		const chat = await GroupChatModel.findOneAndUpdate(
			{
				_id: chatId,
				kind: "group",
				memberCount: { $lt: GROUP_CHAT_MAX_MEMBERS },
			},
			{ $inc: { memberCount: 1 } },
			{ returnDocument: "after", session }
		).lean<{ seq: number }>();
		if (!chat) {
			throw groupFull();
		}
		await GroupChatMemberModel.create(
			[
				{
					chatId,
					joinedAt: new Date(),
					kind: "group",
					readSeq: chat.seq,
					sinceSeq: chat.seq,
					userId: viewerId,
				},
			],
			{ session }
		);
		await signalMembers({ _id: chatId, kind: "group" }, session);
	});
	await clearInviteBell(chatId, viewerId);
}

/** The answer is kept: they are not asked into this group again for a while. */
export async function declineInvite(
	viewerId: ObjectId,
	ref: string
): Promise<void> {
	const chatId = groupIdOf(ref);
	await withTransaction(async (session) => {
		const { matchedCount } = await GroupInviteModel.updateOne(
			{ chatId, state: "open", userId: viewerId },
			{ $set: { at: new Date(), state: "declined" } },
			{ session }
		);
		if (matchedCount === 0) {
			throw chatNotFound();
		}
		await signalMembers({ _id: chatId, kind: "group" }, session, [viewerId]);
	});
	await clearInviteBell(chatId, viewerId);
}
