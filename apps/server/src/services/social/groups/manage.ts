// Starting a group and changing its name or picture (#1964).
import type {
	CreateGroupChatInput,
	EditGroupChatInput,
	GroupPlayersAdded,
} from "@hype/contracts/group-chats";
import { GroupChatMemberModel, GroupChatModel, mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { ownStillPicture } from "../../flair/own-picture";
import { SocialError } from "../errors";
import { chatNotFound, openChat, openGroup } from "./access";
import {
	assertRoomForGroup,
	bringIn,
	candidatesOf,
	playersAdded,
} from "./adding";
import { ringForInvites } from "./bells";
import { signalChanged, signalMembers } from "./signals";

type ObjectId = mongoose.Types.ObjectId;

/**
 * The fields of a picture: always one of the player's own uploads, which
 * passed the upload checks. The address comes from that row, never from them.
 */
async function pictureOf(
	viewerId: ObjectId,
	pictureId: string
): Promise<{ pictureId: ObjectId; pictureUrl: string }> {
	const picture = await ownStillPicture(viewerId, pictureId);
	if (!picture) {
		throw new SocialError(
			404,
			"PICTURE_NOT_FOUND",
			"That picture is not one of your uploads. Upload it again."
		);
	}
	return { pictureId: picture.rowId, pictureUrl: picture.url };
}

/** A new group of the player and those they name. */
export async function createGroup(
	viewerId: ObjectId,
	input: CreateGroupChatInput
): Promise<GroupPlayersAdded> {
	await assertRoomForGroup(viewerId);
	const [picture, candidates] = await Promise.all([
		input.pictureId ? pictureOf(viewerId, input.pictureId) : {},
		candidatesOf(viewerId, input.players),
	]);
	const chatId = new mongoose.Types.ObjectId();
	const done = await withTransaction(async (session) => {
		const now = new Date();
		await GroupChatModel.create(
			[
				{
					_id: chatId,
					createdAt: now,
					kind: "group",
					lastAt: now,
					memberCount: 1,
					name: input.name,
					ownerId: viewerId,
					seq: 0,
					...picture,
				},
			],
			{ session }
		);
		await GroupChatMemberModel.create(
			[
				{
					chatId,
					// Before everybody they bring: the first to join is the owner.
					joinedAt: now,
					kind: "group",
					sinceSeq: 0,
					userId: viewerId,
				},
			],
			{ session }
		);
		return await bringIn(
			{ _id: chatId, seq: 0 },
			viewerId,
			candidates,
			session
		);
	});
	await ringForInvites(
		{ _id: chatId, name: input.name },
		viewerId,
		done.invited.map((row) => row.userId)
	);
	return playersAdded(chatId, input.players, done);
}

/** Changes the name or picture. Every member of a group may. */
export async function editGroup(
	viewerId: ObjectId,
	ref: string,
	input: EditGroupChatInput
): Promise<void> {
	const chat = await openGroup(viewerId, ref);
	const set = {
		...(input.name === undefined ? {} : { name: input.name }),
		...(input.pictureId ? await pictureOf(viewerId, input.pictureId) : {}),
	};
	const update = {
		...(Object.keys(set).length > 0 ? { $set: set } : {}),
		...(input.pictureId === null
			? { $unset: { pictureId: 1 as const, pictureUrl: 1 as const } }
			: {}),
	};
	await withTransaction(async (session) => {
		const inside = await GroupChatMemberModel.exists({
			chatId: chat._id,
			userId: viewerId,
		}).session(session);
		if (!inside) {
			throw chatNotFound();
		}
		await GroupChatModel.updateOne({ _id: chat._id }, update, { session });
		await signalMembers(chat, session);
	});
}

/** Turns the bells of a chat off or on, for the player alone. */
export async function muteChat(
	viewerId: ObjectId,
	ref: string,
	muted: boolean
): Promise<void> {
	const chat = await openChat(viewerId, ref);
	await withTransaction(async (session) => {
		await GroupChatMemberModel.updateOne(
			{ chatId: chat._id, userId: viewerId },
			{ $set: { muted } },
			{ session }
		);
		await signalChanged(chat._id, [viewerId], session);
	});
}
