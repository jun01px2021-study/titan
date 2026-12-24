// Tells staff that a writer sent a post for review (#232): a card in the staff
// channel on Discord (../support/discord.ts) that links to the review page. It
// names the post and its writer and never carries the text, which nobody
// outside the site reads before staff publish it.
import { WRITER_POSTS_HREF } from "@hype/contracts/blog-drafts";

import { loadProfileCards } from "../core/user-cards";
import {
	alertStaff,
	DISCORD_COLORS,
	type StaffAlert,
} from "../support/discord";

export const writerPostAlert = (
	title: string,
	writerName: string
): StaffAlert => ({
	color: DISCORD_COLORS.created,
	description: title,
	path: WRITER_POSTS_HREF,
	title: `New blog post to review from ${writerName}`,
});

/** Never throws: the post is sent either way. */
export async function alertWriterPost(
	title: string,
	userId: string
): Promise<void> {
	try {
		const card = (await loadProfileCards([userId])).get(userId);
		alertStaff(writerPostAlert(title, card?.name || "a writer"));
	} catch {
		// The queue and its count in the staff menu show it too.
	}
}
