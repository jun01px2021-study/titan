// An update is told once in the chat of every game server when it starts to
// show in game (#188): the headline and the hint to type !news. The line goes
// the way of the event lines (#402, services/events/game-chat.ts).
//
// `game.toldAt` on the update is the claim. It is set in the transaction that
// queues the line, so an update is not told twice, and not lost when the API
// stops in between. Only one that began to show within NEWS_CATCHUP_MS is told:
// one that started while the API was down for longer stays quiet, and an
// importer that wants no line sets `toldAt` itself.
import { UpdateEntryModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { queueInGameBroadcast } from "../casino/common";
import { titleList } from "../events/game-chat";

/** An update that began to show longer ago than this is old news. */
export const NEWS_CATCHUP_MS = 60 * 60_000;

/** The chat line for updates that start to show, as `sm_ga_chat` takes it. */
export const newsLine = (items: readonly { title: string }[]): string =>
	`{titanwhite}Update: ${titleList(items)} (type {titanblue}!news{titanwhite} to read more)`;

/** Updates still to be told: they show now, or start later. */
export function untoldNews(now: Date) {
	const since = new Date(now.getTime() - NEWS_CATCHUP_MS);
	return {
		// A start in the past is new too when it was written just now.
		$or: [{ "game.startsAt": { $gt: since } }, { createdAt: { $gt: since } }],
		"game.endsAt": { $gt: now },
		"game.toldAt": null,
		hidden: { $ne: true },
	};
}

interface NewsTold {
	/** Updates told by this run, all in one line. */
	news: number;
	/** Servers the line is queued for. */
	servers: number;
}

/** Tell every game server the updates that started to show. */
export async function tellNews(now = new Date()): Promise<NewsTold> {
	const due = { ...untoldNews(now), "game.startsAt": { $lte: now } };
	if (!(await UpdateEntryModel.exists(due))) {
		return { news: 0, servers: 0 };
	}
	return withTransaction(async (session) => {
		const items = await UpdateEntryModel.find(due)
			.sort({ "game.startsAt": -1, _id: -1 })
			.select("title")
			.session(session)
			.lean();
		if (items.length === 0) {
			return { news: 0, servers: 0 };
		}
		// Two runs at once: the second one conflicts here, retries and finds none.
		await UpdateEntryModel.updateMany(
			{ _id: { $in: items.map(({ _id }) => _id) } },
			{ $set: { "game.toldAt": now } },
			{ session, timestamps: false }
		);
		const servers = await queueInGameBroadcast(
			{ chat: newsLine(items) },
			session
		);
		return { news: items.length, servers };
	});
}
