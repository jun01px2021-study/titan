// A website news item is told once in the chat of every game server when it
// starts to show (#188): the headline and the hint to type !news. The line
// goes the way of the event lines (#402, services/events/game-chat.ts).
//
// `toldAt` on the item is the claim. It is set in the transaction that queues
// the line, so an item is not told twice, and not lost when the API stops in
// between. Only an item that began to show within NEWS_CATCHUP_MS is told:
// the news from before this job existed, and news that started while the API
// was down for longer, stay quiet.
import { ServerNewsModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { queueInGameBroadcast } from "../casino/common";
import { titleList } from "../events/game-chat";

/** An item that began to show longer ago than this is old news. */
export const NEWS_CATCHUP_MS = 60 * 60_000;

/** The chat line for news that starts to show, as `sm_ga_chat` takes it. */
export const newsLine = (items: readonly { title: string }[]): string =>
	`{titanwhite}News: ${titleList(items)} (type {titanblue}!news{titanwhite} to read more)`;

/** News that is still to be told: it shows now, or starts later. */
export function untoldNews(now: Date) {
	const since = new Date(now.getTime() - NEWS_CATCHUP_MS);
	return {
		// A start in the past is new too when the item was written just now.
		$or: [{ startsAt: { $gt: since } }, { createdAt: { $gt: since } }],
		endsAt: { $gt: now },
		legacyId: { $exists: false },
		toldAt: null,
	};
}

interface NewsTold {
	/** Items told by this run, all in one line. */
	news: number;
	/** Servers the line is queued for. */
	servers: number;
}

/** Tell every game server the news that started to show. */
export async function tellNews(now = new Date()): Promise<NewsTold> {
	const due = { ...untoldNews(now), startsAt: { $lte: now } };
	if (!(await ServerNewsModel.exists(due))) {
		return { news: 0, servers: 0 };
	}
	return withTransaction(async (session) => {
		const items = await ServerNewsModel.find(due)
			.sort({ startsAt: -1, _id: -1 })
			.select("title")
			.session(session)
			.lean();
		if (items.length === 0) {
			return { news: 0, servers: 0 };
		}
		// Two runs at once: the second one conflicts here, retries and finds none.
		await ServerNewsModel.updateMany(
			{ _id: { $in: items.map(({ _id }) => _id) } },
			{ $set: { toldAt: now } },
			{ session, timestamps: false }
		);
		const servers = await queueInGameBroadcast(
			{ chat: newsLine(items) },
			session
		);
		return { news: items.length, servers };
	});
}
