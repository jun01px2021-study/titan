// Drafts of posts (#240): list, save and delete. Every query names the
// writer, so nobody reaches another player's draft, staff included.
import type { PostDraft, PostDraftBody } from "@hype/contracts/post-drafts";
import type { ReplyAudience } from "@hype/contracts/social";
import {
	POST_DRAFT_MAX,
	type PostAudience,
} from "@hype/contracts/social-limits";
import { type mongoose, PostDraftModel } from "@hype/db";

import { loadAuthors, unknownAuthor } from "./authors";
import { removeUnusedPictures } from "./draft-pictures";
import { isDuplicateKey, SocialError, socialNotFound } from "./errors";
import { userBySteamId } from "./follows";

type ObjectId = mongoose.Types.ObjectId;

interface DraftRow {
	_id: string;
	approveReplies?: boolean;
	audience?: PostAudience;
	cardOff?: string | null;
	guestbookOfId?: ObjectId | null;
	pictures: string[];
	replyAudience?: ReplyAudience;
	text: string;
	updatedAt: Date;
}

type Owners = Awaited<ReturnType<typeof loadAuthors>>;

function toDraft(row: DraftRow, owners: Owners): PostDraft {
	// A guestbook whose player is gone stays a guestbook draft, so it can
	// never turn into an ordinary post.
	const ownerId = row.guestbookOfId ? String(row.guestbookOfId) : null;
	const owner = ownerId
		? (owners.get(ownerId) ?? unknownAuthor(ownerId))
		: null;
	return {
		approveReplies: row.approveReplies ?? false,
		audience: row.audience ?? "public",
		cardOff: row.cardOff ?? null,
		guestbook: owner ? { name: owner.name, steamId: owner.steamId } : null,
		id: row._id,
		pictures: row.pictures,
		replyAudience: row.replyAudience ?? "anyone",
		text: row.text,
		updatedAt: row.updatedAt.toISOString(),
	};
}

/** The writer's drafts, last saved first. */
export async function listDrafts(
	userId: ObjectId
): Promise<{ items: PostDraft[] }> {
	const rows = await PostDraftModel.find({ userId })
		.sort({ updatedAt: -1, _id: -1 })
		.limit(POST_DRAFT_MAX)
		.lean<DraftRow[]>();
	const owners = await loadAuthors(rows.map((row) => row.guestbookOfId));
	return { items: rows.map((row) => toDraft(row, owners)) };
}

async function assertRoom(userId: ObjectId, id: string): Promise<void> {
	const [known, count] = await Promise.all([
		PostDraftModel.exists({ _id: id, userId }),
		PostDraftModel.countDocuments({ userId }),
	]);
	if (!known && count >= POST_DRAFT_MAX) {
		throw new SocialError(
			409,
			"DRAFT_LIMIT",
			`You can keep ${POST_DRAFT_MAX} drafts. Delete one to save another.`
		);
	}
}

/**
 * Saves draft `id` as it stands now: makes it, or replaces its content. An
 * upload this save took out goes, unless something else uses it.
 */
export async function saveDraft(
	userId: ObjectId,
	id: string,
	body: PostDraftBody
): Promise<PostDraft> {
	const [guestbookOf] = await Promise.all([
		body.guestbookSteamId === null
			? null
			: userBySteamId(body.guestbookSteamId),
		assertRoom(userId, id),
	]);
	const content = {
		approveReplies: body.approveReplies,
		audience: body.audience,
		cardOff: body.cardOff,
		guestbookOfId: guestbookOf?.userId ?? null,
		pictures: body.pictures,
		replyAudience: body.replyAudience,
		text: body.text,
		updatedAt: new Date(),
	};
	// Answers the draft as it was before, to see which pictures it lost.
	const write = (upsert: boolean) =>
		PostDraftModel.findOneAndUpdate(
			{ _id: id, userId },
			{ $set: content },
			{ returnDocument: "before", upsert }
		).lean<DraftRow>();
	let before: DraftRow | null;
	try {
		before = await write(true);
	} catch (error) {
		if (!isDuplicateKey(error)) {
			throw error;
		}
		// The id exists: the same writer's first save sent twice at once, or
		// another player's draft, which this does not match.
		before = await write(false);
		if (!before) {
			throw socialNotFound("That draft was not found.");
		}
	}
	const kept = new Set(body.pictures);
	await removeUnusedPictures(
		userId,
		(before?.pictures ?? []).filter((url) => !kept.has(url))
	);
	const owners = await loadAuthors([content.guestbookOfId]);
	return toDraft({ _id: id, ...content }, owners);
}

/**
 * Deletes the writer's draft `id`; fine when it is already gone. Its pictures
 * go too when nothing else uses them, unless it was `posted`.
 */
export async function deleteDraft(
	userId: ObjectId,
	id: string,
	{ posted }: { posted: boolean }
): Promise<void> {
	const row = await PostDraftModel.findOneAndDelete({
		_id: id,
		userId,
	}).lean<DraftRow>();
	if (row && !posted) {
		await removeUnusedPictures(userId, row.pictures);
	}
}
