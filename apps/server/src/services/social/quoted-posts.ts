// The cards of quoted posts (#789). Each is read for the one who looks: a
// post they could not open gives no card, whoever quoted it and whatever it
// was when it was quoted. The quote then says that it is not available.
import { DELETED, PostModel, WITH_GUILD_ONLY } from "@hype/db";
import { guildPostAccess } from "../guilds/post-access";
import { blockedIdsOf, notByBlocked } from "./block-checks";
import { POST_FIELDS, type PostLean } from "./post-fields";
import { isDisplayablePost } from "./post-visibility";
import type { Viewer } from "./viewer";

/**
 * The quoted posts the viewer may open, by id. `serialize` is
 * `serializePosts` of ./posts, which asks for these.
 */
export async function loadQuotedPosts<Post extends { id: string }>(
	posts: readonly PostLean[],
	viewer: Viewer | null,
	serialize: (posts: PostLean[]) => Promise<Post[]>
): Promise<Map<string, Post>> {
	const ids = posts.flatMap((post) =>
		(post.deleted ?? 0) === DELETED.visible ? (post.quotedPostId ?? []) : []
	);
	if (ids.length === 0) {
		return new Map();
	}
	const docs = await PostModel.find(
		{
			_id: { $in: ids },
			deleted: DELETED.visible,
			...notByBlocked("authorId", await blockedIdsOf(viewer?.id)),
		},
		POST_FIELDS,
		WITH_GUILD_ONLY
	).lean<PostLean[]>();
	const access = await Promise.all(
		docs.map((doc) => guildPostAccess(doc, viewer))
	);
	const readable = docs.filter(
		(doc, i) => access[i] !== "none" && isDisplayablePost(doc)
	);
	const items = await serialize(readable);
	return new Map(items.map((item) => [item.id, item]));
}
