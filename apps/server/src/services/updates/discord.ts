// The Discord post of an update staff ticked Discord for (#1962), when its
// date comes. `discordAt` on the row is the claim: a later edit never posts it
// again. What Discord cannot take now waits in the feed's own queue (post.ts).
import { updatePath } from "@hype/contracts/updates-limits";
import { type mongoose, UpdateEntryModel } from "@hype/db";

import { ENV } from "../../env.server";
import { postToFeed } from "../discord-feeds/post";
import { discordText } from "../discord-feeds/text";
import { feedTarget } from "../discord-feeds/webhooks";
import { announcementBody } from "../social/announce";

/** An update that went out, or was edited, longer ago than this stays quiet. */
export const DISCORD_CATCHUP_MS = 24 * 60 * 60_000;

/** Updates that Discord still has to get, now or later. */
export function unpostedUpdates(now: Date) {
	const since = new Date(now.getTime() - DISCORD_CATCHUP_MS);
	return {
		$or: [{ date: { $gt: since } }, { updatedAt: { $gt: since } }],
		discordAt: null,
		hidden: { $ne: true },
		"shows.discord": true,
	};
}

interface Claimed {
	_id: mongoose.Types.ObjectId;
	cover?: { url?: string | null } | null;
	slug: string;
	summary: string;
	title: string;
}

/** Post what is due. Returns how many went out, or will. */
export async function postUpdates(now = new Date()): Promise<number> {
	if (!feedTarget("announcements")) {
		return 0;
	}
	const due = { ...unpostedUpdates(now), date: { $lte: now } };
	const rows = await UpdateEntryModel.find(due)
		.sort({ date: 1, _id: 1 })
		.select("_id")
		.lean();
	let posted = 0;
	for (const { _id } of rows) {
		// biome-ignore lint/performance/noAwaitInLoops: one post at a time, in order
		const claimed = await UpdateEntryModel.findOneAndUpdate(
			{ ...due, _id },
			{ $set: { discordAt: now } },
			{ timestamps: false }
		).lean<Claimed>();
		if (!claimed) {
			continue;
		}
		const { summary, title } = claimed;
		const result = await postToFeed(
			"announcements",
			`update:${String(_id)}`,
			announcementBody(
				{
					author: "Update",
					description:
						summary === title ? undefined : discordText(summary, 600),
					image: claimed.cover?.url,
					title: discordText(title, 256),
					url: updatePath(claimed.slug),
				},
				ENV.DISCORD_ANNOUNCEMENTS_ROLE_ID
			)
		);
		// A refused post keeps its claim: the same text would be refused again.
		if (result !== "failed") {
			posted += 1;
		}
	}
	return posted;
}
