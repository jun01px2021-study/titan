// What a "New Like" says about the post it is for (#1662): a short piece of
// its text, so the player sees which post was liked.
import { DELETED, PostModel, WITH_GUESTBOOK, WITH_GUILD_ONLY } from "@hype/db";
import type { LegacyTextDoc } from "@hype/db/lib/legacy-content";

import { contentPlainSource } from "./content-text";
import { snippet } from "./notify";

const BARE = "liked your post.";
const POST_ID_RE = /^[a-f0-9]{24}$/u;

/** `liked your post: "Nice map"`; a post without text has no quote. */
export function likedPost(post: LegacyTextDoc): string {
	const quote = snippet(contentPlainSource(post).trim());
	return quote ? `liked your post: "${quote}"` : BARE;
}

interface LikeRow {
	_id: unknown;
	message?: string | null;
	payload?: unknown;
	type?: string | null;
}

/** The liked post of a row stored without its quote. */
function bareLikeOf(row: LikeRow): string | null {
	if (row.type !== "social.like" || !row.message?.endsWith(` ${BARE}`)) {
		return null;
	}
	const { postId } = (row.payload ?? {}) as { postId?: unknown };
	return typeof postId === "string" && POST_ID_RE.test(postId) ? postId : null;
}

/**
 * The messages, by notification id, of likes stored before they carried a
 * quote. Reads the reader's own posts only, all at once, and nothing when no
 * row needs it.
 */
export async function quoteLikedPosts(
	rows: readonly LikeRow[],
	readerId: string
): Promise<Map<string, string>> {
	const messages = new Map<string, string>();
	const wanted = new Set(rows.flatMap((row) => bareLikeOf(row) ?? []));
	if (wanted.size === 0) {
		return messages;
	}
	const posts = await PostModel.find(
		{ _id: { $in: [...wanted] }, authorId: readerId, deleted: DELETED.visible },
		null,
		{ ...WITH_GUILD_ONLY, ...WITH_GUESTBOOK }
	).lean();
	const byId = new Map(posts.map((post) => [String(post._id), post]));
	for (const row of rows) {
		const post = byId.get(bareLikeOf(row) ?? "");
		if (post && row.message) {
			messages.set(
				String(row._id),
				`${row.message.slice(0, -BARE.length)}${likedPost(post)}`
			);
		}
	}
	return messages;
}
