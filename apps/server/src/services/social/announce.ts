// What the social pages post in Discord: a blog post when it is first
// published (legacy blog.php), and new activity posts and replies (legacy
// add_post.php / post_comment.php). A blog post is announced once: the first publish claims `announcedAt`, so later edits never
// repost; a post given up at once (Discord calls it invalid) releases the claim
// so the next publish tries again.
import { BlogPostModel, type mongoose } from "@hype/db";

import { ENV } from "../../env.server";
import { type Card, cardMessage } from "../discord-feeds/card";
import { postInBackground, postToFeed } from "../discord-feeds/post";
import { discordText } from "../discord-feeds/text";
import { feedTarget } from "../discord-feeds/webhooks";
import { previewText } from "../events/queries";

/** The card, with a ping of the configured role (only that role may ping). */
export function announcementBody(card: Card, roleId?: string | null) {
	const message = cardMessage(card);
	return roleId
		? {
				...message,
				allowed_mentions: { parse: [], roles: [roleId] },
				content: `<@&${roleId}>`,
			}
		: message;
}

/**
 * Announce blog post `id` when it is visible and not yet announced. Call after the
 * publishing transaction committed. True when it is posted, or will be.
 */
export async function announcePublished(
	id: mongoose.Types.ObjectId | string
): Promise<boolean> {
	if (!feedTarget("announcements")) {
		return false;
	}
	const now = new Date();
	const claimed = await BlogPostModel.findOneAndUpdate(
		{ _id: id, announcedAt: { $exists: false }, visible: true },
		{ $set: { announcedAt: now } },
		{ projection: { banner: 1, content: 1, title: 1 } }
	).lean<{
		_id: mongoose.Types.ObjectId;
		banner?: string;
		content?: string;
		title?: string;
	}>();
	if (!claimed) {
		return false;
	}
	const result = await postToFeed(
		"announcements",
		// The claim is what makes it once; the time lets a refused post go again.
		`blog:${String(claimed._id)}:${now.getTime()}`,
		announcementBody(
			{
				author: "New blog post",
				description: discordText(previewText(claimed.content ?? ""), 600),
				image: claimed.banner,
				title: discordText(claimed.title || "titan.tf", 256),
				url: `/blog/${String(claimed._id)}`,
			},
			ENV.DISCORD_ANNOUNCEMENTS_ROLE_ID
		)
	);
	if (result === "failed") {
		await BlogPostModel.updateOne(
			{ _id: claimed._id, announcedAt: now },
			{ $unset: { announcedAt: 1 } }
		);
	}
	return result === "sent" || result === "queued";
}

/**
 * A new activity post in the community channel. The link only: what the
 * player wrote, name included, never shows under the site's name.
 */
export function announcePost(postId: string): void {
	postInBackground(
		"activity",
		`post:${postId}`,
		cardMessage({ title: "New post", url: `/activity/${postId}` })
	);
}

/** A reply to an activity post: one escaped line, no live links. */
export function announceReply(reply: {
	authorName: string;
	commentId: mongoose.Types.ObjectId | string;
	content: string;
	postId: string;
}): void {
	postInBackground(
		"activity",
		`comment:${String(reply.commentId)}`,
		cardMessage({
			description: discordText(reply.content, 1700),
			title: `${discordText(reply.authorName, 64)} replied`,
			url: `/activity/${reply.postId}`,
		})
	);
}
