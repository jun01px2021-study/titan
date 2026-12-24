// The pictures of post drafts that go away (#240). An upload in a deleted
// draft is removed from storage, unless the writer uses it somewhere else: a
// post, comment, forum text or reply waiting for approval, another draft, a
// profile theme (#1783), nameplate or avatar frame (#1630) of their own, one
// they sent to the Workshop, or their avatar. Apart from ./post-drafts so
// account deletion can use it without the rest of the social services.
import { DomainError } from "@hype/contracts/errors";
import {
	CommentModel,
	ForumCommentModel,
	ForumThreadModel,
	GroupChatMemberModel,
	GroupChatModel,
	LookPieceModel,
	type mongoose,
	PendingReplyModel,
	PostDraftModel,
	PostModel,
	ProfileModel,
	ThemeDesignModel,
	WorkshopSubmissionModel,
} from "@hype/db";

import { logEvent } from "../../lib/request-log";
import { mediaBucket } from "../media/storage";
import { removeMedia } from "../media/uploads";

type ObjectId = mongoose.Types.ObjectId;

/** The id of one of our uploads, from its public address. */
const UPLOAD_RE = /\/uploads\/([0-9a-f]{32})\.(?:gif|webp)$/;

/** The function of a Workshop item worn on the website holds its whole look. */
const LOOK_FUNCTION_RE = /^Site_Flair:/;

/** Pictures of the groups they are in: each shows until it is changed (#1964). */
async function groupPictures(userId: ObjectId): Promise<string[]> {
	const mine = await GroupChatMemberModel.find(
		{ kind: "group", userId },
		{ chatId: 1 }
	).lean<{ chatId: ObjectId }[]>();
	const groups = await GroupChatModel.find(
		{ _id: { $in: mine.map((row) => row.chatId) } },
		{ pictureUrl: 1 }
	).lean<{ pictureUrl?: string | null }[]>();
	return groups.map((group) => group.pictureUrl ?? "");
}

/** Everything of the writer's that can show an upload, as one text. */
async function textsWithUploads(userId: ObjectId): Promise<string> {
	// The raw collections: removed and restricted posts count as well.
	const written = [
		PostModel.collection,
		CommentModel.collection,
		ForumThreadModel.collection,
		ForumCommentModel.collection,
		PendingReplyModel.collection,
	];
	const [drafts, designs, pieces, sent, profile, rows] = await Promise.all([
		PostDraftModel.find({ userId })
			.select({ pictures: 1, text: 1 })
			.lean<{ pictures: string[]; text: string }[]>(),
		ThemeDesignModel.find({ userId })
			.select({ draft: 1, look: 1 })
			.lean<{ draft?: unknown; look?: unknown }[]>(),
		LookPieceModel.find({ userId })
			.select({ piece: 1 })
			.lean<{ piece: string }[]>(),
		// Refused and removed ones too: staff can still look at them.
		WorkshopSubmissionModel.find({ itemFunction: LOOK_FUNCTION_RE, userId })
			.select({ itemFunction: 1 })
			.lean<{ itemFunction: string }[]>(),
		ProfileModel.collection.findOne(
			{ userId },
			{ projection: { avatarChoice: 1 } }
		),
		Promise.all(
			written.map((collection) =>
				collection
					.find(
						{ authorId: userId, message: { $regex: "/uploads/" } },
						{ projection: { message: 1 } }
					)
					.toArray()
			)
		),
	]);
	return [
		...drafts.flatMap((draft) => [draft.text, ...draft.pictures]),
		...designs.map(({ draft, look }) => JSON.stringify([draft, look])),
		...(await groupPictures(userId)),
		...pieces.map(({ piece }) => piece),
		...sent.map(({ itemFunction }) => itemFunction),
		String(profile?.avatarChoice?.upload ?? ""),
		String(profile?.avatarChoice?.motion?.upload ?? ""),
		...rows.flat().map((row) => String(row.message)),
	].join("\n");
}

async function removeUpload(userId: ObjectId, id: string): Promise<void> {
	try {
		await removeMedia({ id: userId.toHexString(), staff: false }, id);
	} catch (error) {
		// Someone else's picture, or one already removed: nothing to do.
		if (error instanceof DomainError && error.status < 500) {
			return;
		}
		logEvent("warn", { action: "social.draft_picture_left", id }, error);
	}
}

/**
 * Removes the writer's own uploads among `pictures` that nothing else of
 * theirs uses. Call it after the draft is gone. A failure leaves the picture
 * in storage and never fails the caller.
 */
export async function removeUnusedPictures(
	userId: ObjectId,
	pictures: readonly string[]
): Promise<void> {
	const ids = new Set(
		pictures.flatMap((url) => UPLOAD_RE.exec(url)?.[1] ?? [])
	);
	if (ids.size === 0 || !mediaBucket()) {
		return;
	}
	try {
		const texts = await textsWithUploads(userId);
		for (const id of ids) {
			if (!texts.includes(id)) {
				// biome-ignore lint/performance/noAwaitInLoops: each one writes the same storage total
				await removeUpload(userId, id);
			}
		}
	} catch (error) {
		logEvent("warn", { action: "social.draft_pictures_left" }, error);
	}
}

/** Account deletion: every draft of the player, then their unused pictures. */
export async function eraseDrafts(userId: ObjectId): Promise<number> {
	const rows = await PostDraftModel.find({ userId })
		.select({ pictures: 1 })
		.lean<{ pictures: string[] }[]>();
	const { deletedCount } = await PostDraftModel.deleteMany({ userId });
	await removeUnusedPictures(
		userId,
		rows.flatMap((row) => row.pictures)
	);
	return deletedCount;
}
