// The block checks every read and write asks (#216). A block is one way:
// the blocker stops seeing the blocked player's posts, comments and chat
// lines, and the blocked player may no longer follow, reply to, mention,
// gift or send trade offers to the blocker. Kept free of the other social
// services so any of them (and chat, trading, gifts) can import it.
import { BLOCK_MAX, BLOCKED_TEXT } from "@hype/contracts/blocks";
import { BlockModel, mongoose, ProfileModel } from "@hype/db";

import { SocialError } from "./errors";

type ObjectId = mongoose.Types.ObjectId;
type Id = string | ObjectId;

const oid = (id: Id): ObjectId =>
	typeof id === "string" ? new mongoose.Types.ObjectId(id) : id;

const validId = (id: Id | null | undefined): id is Id =>
	Boolean(id) && (typeof id !== "string" || mongoose.isValidObjectId(id));

/** The players `viewerId` blocked (none when signed out). */
export async function blockedIdsOf(
	viewerId: Id | null | undefined
): Promise<ObjectId[]> {
	if (!validId(viewerId)) {
		return [];
	}
	const rows = await BlockModel.find({ blockerId: oid(viewerId) }, "blockedId")
		.sort({ createdAt: -1, _id: -1 })
		.limit(BLOCK_MAX)
		.lean<{ blockedId: ObjectId }[]>();
	return rows.map((r) => r.blockedId);
}

/** The SteamID64s of the players `viewerId` blocked (chat rows carry these). */
export async function blockedSteamIdsOf(
	viewerId: Id | null | undefined
): Promise<string[]> {
	const ids = await blockedIdsOf(viewerId);
	if (ids.length === 0) {
		return [];
	}
	const rows = await ProfileModel.find(
		{ userId: { $in: ids } },
		{ steamId: 1 }
	).lean<{ steamId: string }[]>();
	return rows.map((r) => r.steamId);
}

/** Which of `recipientIds` blocked `senderId`, as id strings. */
export async function blockersAmong(
	senderId: Id | null | undefined,
	recipientIds: readonly Id[]
): Promise<Set<string>> {
	const targets = recipientIds.filter(validId);
	if (!validId(senderId) || targets.length === 0) {
		return new Set();
	}
	const rows = await BlockModel.find(
		{ blockedId: oid(senderId), blockerId: { $in: targets.map(oid) } },
		"blockerId"
	).lean<{ blockerId: ObjectId }[]>();
	return new Set(rows.map((r) => String(r.blockerId)));
}

/** Which of `others` blocked `viewerId` or were blocked by them, as id strings. */
export async function blockedEitherWay(
	viewerId: Id | null | undefined,
	others: readonly Id[]
): Promise<Set<string>> {
	const ids = others.filter(validId).map(oid);
	if (!validId(viewerId) || ids.length === 0) {
		return new Set();
	}
	const me = oid(viewerId);
	const rows = await BlockModel.find(
		{
			$or: [
				{ blockedId: { $in: ids }, blockerId: me },
				{ blockedId: me, blockerId: { $in: ids } },
			],
		},
		{ blockedId: 1, blockerId: 1 }
	).lean<{ blockedId: ObjectId; blockerId: ObjectId }[]>();
	return new Set(
		rows.map((r) => String(r.blockerId.equals(me) ? r.blockedId : r.blockerId))
	);
}

/** Whether either of the two blocked the other. */
export async function eitherBlocked(a: Id, b: Id): Promise<boolean> {
	if (!(validId(a) && validId(b))) {
		return false;
	}
	const found = await BlockModel.exists({
		$or: [
			{ blockedId: oid(b), blockerId: oid(a) },
			{ blockedId: oid(a), blockerId: oid(b) },
		],
	});
	return Boolean(found);
}

export const blockedError = () => new SocialError(403, "BLOCKED", BLOCKED_TEXT);

/**
 * Refuses an interaction between two players when either blocked the other
 * (403 BLOCKED): a blocked player cannot reach the blocker, and the blocker
 * has to unblock before reaching them.
 */
export async function assertNotBlocked(actorId: Id, targetId: Id) {
	if (await eitherBlocked(actorId, targetId)) {
		throw blockedError();
	}
}

/** A Mongo clause leaving out rows written by players the viewer blocked. */
export const notByBlocked = (field: string, blocked: readonly ObjectId[]) =>
	blocked.length > 0 ? { [field]: { $nin: blocked } } : {};
