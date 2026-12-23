// The post or page thread a viewer may read or answer, or 404: every read and
// write under one asks here first.
import {
	DELETED,
	PostModel,
	WITH_GUESTBOOK,
	WITH_GUILD_ONLY,
	WITH_PAGE_THREADS,
} from "@hype/db";
import { guildPostAccess } from "../guilds/post-access";
import { socialForbidden, socialNotFound } from "./errors";
import { isObjectIdString } from "./ids";
import type { Viewer } from "./viewer";

type Reader = Pick<Viewer, "id" | "role"> | null;

async function findVisible(
	postId: string,
	viewer: Reader,
	need: "read" | "write",
	withPages: boolean
) {
	if (!isObjectIdString(postId)) {
		throw socialNotFound("Post not found");
	}
	const post = await PostModel.findOne(
		{ _id: postId, deleted: DELETED.visible },
		null,
		{
			...WITH_GUILD_ONLY,
			...WITH_GUESTBOOK,
			...(withPages ? WITH_PAGE_THREADS : {}),
		}
	).lean();
	const access = post ? await guildPostAccess(post, viewer) : "none";
	if (!post || access === "none") {
		throw socialNotFound("Post not found");
	}
	if (need === "write" && access === "read") {
		throw socialForbidden("Only members of the guild can answer this post");
	}
	return post;
}

/**
 * Visible post or 404. A guild-only post is there for its members and staff
 * only; `need: "write"` (like, comment, follow) is for the members alone. One
 * in the guestbook of a private profile is there for the owner and staff. The
 * row of a page's comments is no post: 404 (`getVisibleThread` returns it).
 */
export const getVisiblePost = (
	postId: string,
	viewer: Reader,
	need: "read" | "write" = "read"
) => findVisible(postId, viewer, need, false);

/**
 * What a comment is under, or 404: a post as above, or the row of a page's
 * comments (#1636) when the viewer may read that page.
 */
export const getVisibleThread = (
	postId: string,
	viewer: Reader,
	need: "read" | "write" = "read"
) => findVisible(postId, viewer, need, true);
