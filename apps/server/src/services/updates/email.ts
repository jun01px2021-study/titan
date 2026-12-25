// The news email of an update staff ticked email for (#486), when its date
// comes. Only players who turned news mail on get it (it starts off), one mail
// per player and update (idempotency key `news:<update>:<userId>`). `emailAt`
// on the row is set once everyone is queued: a later edit never mails it again.
import { updatePath } from "@hype/contracts/updates-limits";
import { type mongoose, UpdateEntryModel } from "@hype/db";

import { emailSendConfig } from "../email/config";
import { enqueueEmail } from "../email/outbox";
import { openRecapPlayers } from "../email/recap-players";
import { webLink } from "./places";

/** An update that went out, or was edited, longer ago than this is not mailed. */
const CATCHUP_MS = 24 * 60 * 60_000;
/** The longest title the mail takes (templates/news.ts). */
const TITLE_MAX = 150;

const dueUpdates = (now: Date) => {
	const since = new Date(now.getTime() - CATCHUP_MS);
	return {
		$or: [{ date: { $gt: since } }, { updatedAt: { $gt: since } }],
		date: { $lte: now },
		emailAt: null,
		hidden: { $ne: true },
		"shows.email": true,
	};
};

interface DueUpdate {
	_id: mongoose.Types.ObjectId;
	link?: string | null;
	shows?: { site?: boolean | null } | null;
	slug: string;
	summary: string;
	title: string;
}

/** The mail's data: the summary, with a button to the page or the link. */
function newsOf(update: DueUpdate) {
	const url =
		update.shows?.site === false
			? webLink(update.link)
			: updatePath(update.slug);
	return {
		body: update.summary,
		link: url ? { label: "Read more", url } : null,
		title: update.title.slice(0, TITLE_MAX),
	};
}

export interface NewsEmailRunStats {
	queued: number;
	skipped: number;
	updates: number;
}

/** Queue the news emails that are due. */
export async function emailUpdates({
	enqueue = enqueueEmail,
	now = new Date(),
	signal,
}: {
	enqueue?: typeof enqueueEmail;
	now?: Date;
	signal?: AbortSignal;
} = {}): Promise<NewsEmailRunStats> {
	const stats: NewsEmailRunStats = { queued: 0, skipped: 0, updates: 0 };
	if (!emailSendConfig()) {
		return stats;
	}
	const due = await UpdateEntryModel.find(dueUpdates(now))
		.sort({ date: 1, _id: 1 })
		.select({ link: 1, "shows.site": 1, slug: 1, summary: 1, title: 1 })
		.lean<DueUpdate[]>();
	for (const update of due) {
		const keyOf = (userId: string) => `news:${String(update._id)}:${userId}`;
		const data = newsOf(update);
		for (const { userId } of await openRecapPlayers(keyOf, now, "news")) {
			if (signal?.aborted) {
				return stats;
			}
			// biome-ignore lint/performance/noAwaitInLoops: one player at a time keeps the job light and lets the abort signal stop it between players
			const result = await enqueue({
				data,
				idempotencyKey: keyOf(userId),
				kind: "news",
				userId,
			});
			stats[result.status === "queued" ? "queued" : "skipped"] += 1;
		}
		await UpdateEntryModel.updateOne(
			{ _id: update._id },
			{ $set: { emailAt: now } },
			{ timestamps: false }
		);
		stats.updates += 1;
	}
	return stats;
}
