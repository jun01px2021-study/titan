// Bringing players into a group (#1964). Its owner names them; whether a
// player is in at once, is asked first or is left alone follows from blocks,
// from who may write to them, and from what they answered before. The answer
// says which of the three it was and never why.
import type { GroupPlayersAdded } from "@hype/contracts/group-chats";
import {
	GROUP_CHAT_DECLINE_DAYS,
	GROUP_CHAT_MAX_MEMBERS,
	GROUP_CHATS_PER_PLAYER,
} from "@hype/contracts/group-chats-limits";
import {
	GroupChatMemberModel,
	GroupChatModel,
	GroupInviteModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { blockedEitherWay } from "../block-checks";
import { SocialError } from "../errors";
import { settingStop } from "../messages/access";
import { type ChatRow, chatNotFound, notAllowed, openGroup } from "./access";
import { ringForInvites } from "./bells";
import { memberIdsOf, signalChanged } from "./signals";

type ObjectId = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

const DAY_MS = 24 * 60 * 60 * 1000;

/** A player the owner may bring in, and whether they have to be asked. */
export interface Candidate {
	ask: boolean;
	steamId: string;
	userId: ObjectId;
}

export const groupFull = () =>
	new SocialError(
		409,
		"GROUP_FULL",
		`A group holds up to ${GROUP_CHAT_MAX_MEMBERS} players, open invites included.`
	);

/** Refuses when the player is in as many groups as one player can be. */
export async function assertRoomForGroup(userId: ObjectId): Promise<void> {
	const groups = await GroupChatMemberModel.countDocuments({
		kind: "group",
		userId,
	});
	if (groups >= GROUP_CHATS_PER_PLAYER) {
		throw new SocialError(
			409,
			"TOO_MANY_GROUPS",
			`You can be in up to ${GROUP_CHATS_PER_PLAYER} groups. Leave one first.`
		);
	}
}

/** Players in as many groups as one can be, as id strings. */
async function atTheirCap(userIds: readonly ObjectId[]): Promise<Set<string>> {
	const rows = await GroupChatMemberModel.aggregate<{ _id: ObjectId }>([
		{ $match: { kind: "group", userId: { $in: [...userIds] } } },
		{ $group: { _id: "$userId", groups: { $sum: 1 } } },
		{ $match: { groups: { $gte: GROUP_CHATS_PER_PLAYER } } },
	]);
	return new Set(rows.map((row) => String(row._id)));
}

/** The named players the owner may bring in; the others are not in it. */
export async function candidatesOf(
	ownerId: ObjectId,
	steamIds: readonly string[]
): Promise<Candidate[]> {
	const profiles = (
		await ProfileModel.find(
			{ steamId: { $in: [...new Set(steamIds)] } },
			{ steamId: 1, userId: 1 }
		).lean<{ steamId: string; userId?: ObjectId | null }[]>()
	).flatMap(({ steamId, userId }) =>
		userId && !userId.equals(ownerId) ? [{ steamId, userId }] : []
	);
	const ids = profiles.map((row) => row.userId);
	const [blocked, full] = await Promise.all([
		blockedEitherWay(ownerId, ids),
		atTheirCap(ids),
	]);
	return await Promise.all(
		profiles
			.filter((row) => !blocked.has(String(row.userId)))
			.map(async (row) => ({
				...row,
				ask:
					full.has(String(row.userId)) ||
					(await settingStop(ownerId, row.userId)) !== null,
			}))
	);
}

/**
 * Writes the members and open invites of `candidates`. `chat` is the group's
 * row as this transaction read it. Throws GROUP_FULL and then writes nothing.
 */
export async function bringIn(
	chat: Pick<ChatRow, "_id" | "seq">,
	byId: ObjectId,
	candidates: readonly Candidate[],
	session: Session
): Promise<{ added: Candidate[]; invited: Candidate[] }> {
	const members = await memberIdsOf({ _id: chat._id, kind: "group" }, session);
	const asked = await GroupInviteModel.find(
		{ chatId: chat._id },
		{ at: 1, state: 1, userId: 1 },
		{ session }
	).lean<{ at: Date; state: string; userId: ObjectId }[]>();
	const inside = new Set(members.map(String));
	const before = new Map(asked.map((row) => [String(row.userId), row]));
	const now = new Date();
	const declinedSince = now.getTime() - GROUP_CHAT_DECLINE_DAYS * DAY_MS;
	const added: Candidate[] = [];
	const invited: Candidate[] = [];
	for (const candidate of candidates) {
		const id = String(candidate.userId);
		const past = before.get(id);
		const waits =
			past?.state === "open" ||
			(past?.state === "declined" && past.at.getTime() > declinedSince);
		if (inside.has(id) || waits) {
			continue;
		}
		// Whoever left, was removed or declined once is asked, never put back.
		(candidate.ask || past ? invited : added).push(candidate);
	}
	const open = asked.filter((row) => row.state === "open").length;
	if (
		members.length + open + added.length + invited.length >
		GROUP_CHAT_MAX_MEMBERS
	) {
		throw groupFull();
	}
	if (added.length > 0) {
		await GroupChatMemberModel.insertMany(
			added.map(({ userId }) => ({
				chatId: chat._id,
				joinedAt: now,
				kind: "group" as const,
				readSeq: chat.seq,
				sinceSeq: chat.seq,
				userId,
			})),
			{ session }
		);
		await GroupChatModel.updateOne(
			{ _id: chat._id },
			{ $inc: { memberCount: added.length } },
			{ session }
		);
	}
	if (invited.length > 0) {
		await GroupInviteModel.bulkWrite(
			invited.map(({ userId }) => ({
				updateOne: {
					filter: { chatId: chat._id, userId },
					update: { $set: { at: now, byId, state: "open" as const } },
					upsert: true,
				},
			})),
			{ session }
		);
	}
	// The invited too: their list of invites changed. They learn the id of
	// the chat, which their invite carries anyway.
	await signalChanged(
		chat._id,
		[...members, ...[...added, ...invited].map((row) => row.userId)],
		session
	);
	return { added, invited };
}

/** The answer to the owner: every named player once, in the order named. */
export function playersAdded(
	chatId: ObjectId,
	steamIds: readonly string[],
	done: { added: Candidate[]; invited: Candidate[] }
): GroupPlayersAdded {
	const added = done.added.map((row) => row.steamId);
	const invited = done.invited.map((row) => row.steamId);
	const known = new Set([...added, ...invited]);
	return {
		added,
		id: String(chatId),
		invited,
		skipped: [...new Set(steamIds)].filter((id) => !known.has(id)),
	};
}

/** Adds or invites players to a group. Its owner only. */
export async function addPlayers(
	viewerId: ObjectId,
	ref: string,
	steamIds: readonly string[]
): Promise<GroupPlayersAdded> {
	const chat = await openGroup(viewerId, ref);
	if (chat.rank !== "owner") {
		throw notAllowed("Only the owner of a group can add players.");
	}
	const candidates = await candidatesOf(viewerId, steamIds);
	const done = await withTransaction(async (session) => {
		const now = await GroupChatModel.findOne(
			{ _id: chat._id, kind: "group", ownerId: viewerId },
			{ seq: 1 },
			{ session }
		).lean<{ _id: ObjectId; seq: number }>();
		if (!now) {
			throw chatNotFound();
		}
		return await bringIn(now, viewerId, candidates, session);
	});
	await ringForInvites(
		{ _id: chat._id, name: chat.name ?? "" },
		viewerId,
		done.invited.map((row) => row.userId)
	);
	return playersAdded(chat._id, steamIds, done);
}
