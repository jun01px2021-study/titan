// The news of The Hunt: what every server says in its chat (#387), and the
// moments that Discord hears of too (#2027, ./notices.ts). A line has an id,
// so a server says it once however often it asks.
import { HUNT_CARD_COUNT, huntCardName } from "@hype/contracts/hunt";
import { HuntModel } from "@hype/db";
import { HUNT_NEWS_SECONDS, type HuntNews } from "@hype/game-contract";

import { DAY_MS } from "../game/players-chat/util";
import { cluesOf } from "./clues";
import {
	cardsOf,
	type HuntCardDoc,
	type HuntDoc,
	runningHunt,
	winnerCardsOf,
} from "./hunts";

export const unix = (at: Date) => Math.floor(at.getTime() / 1000);

const NAME_MAX = 32;
// Colour codes of the game chat and other control characters, and the braces
// of the plugins' colour tags.
// biome-ignore lint/suspicious/noControlCharactersInRegex: they are what must go
const NOT_IN_CHAT_RE = /[\u0000-\u001F\u007F{}]/gu;

/** A player's name as one plain piece of a chat line. */
export const chatName = (name: string | null | undefined): string =>
	[...(name ?? "").replace(NOT_IN_CHAT_RE, "").trim()]
		.slice(0, NAME_MAX)
		.join("") || "A player";

export type HuntMomentKind = "back" | "lastday" | "over" | "start" | "3days";

/** Something the chat and Discord both hear of. */
export interface HuntMoment {
	at: Date;
	/** The line in the game chat. */
	chat: string;
	hunt: HuntDoc;
	/** One line and one post per key. */
	key: string;
	kind: HuntMomentKind;
}

const before = (at: Date, days: number) =>
	new Date(at.getTime() - days * DAY_MS);

const RULE = "The first with all nine cards wins, else whoever has the most.";

function momentsOfRunning(
	hunt: HuntDoc,
	cards: readonly HuntCardDoc[]
): HuntMoment[] {
	const { endsAt, number, startedAt } = hunt;
	const moments: HuntMoment[] = [];
	const say = (kind: HuntMomentKind, at: Date, key: string, chat: string) =>
		moments.push({ at, chat, hunt, key: `hunt:${key}`, kind });
	if (startedAt) {
		say(
			"start",
			startedAt,
			`${number}:start`,
			"A new hunt has started! Nine cards, hidden one by one on our servers. Prize and clues: titan.tf/hunt"
		);
	}
	if (endsAt) {
		say(
			"3days",
			before(endsAt, 3),
			`${number}:3days`,
			`The Hunt ends in 3 days. ${RULE} titan.tf/hunt`
		);
		say(
			"lastday",
			before(endsAt, 1),
			`${number}:lastday`,
			`The last day of The Hunt! ${RULE} titan.tf/hunt`
		);
	}
	for (const { _id, backAt, card } of cards) {
		if (backAt) {
			say(
				"back",
				backAt,
				`${_id}:${backAt.getTime()}:back`,
				`The ${huntCardName(card)} is back in play.`
			);
		}
	}
	return moments;
}

/** The last hunt that ended since then, with a winner or without. */
const endedSince = async (since: Date): Promise<HuntDoc | null> =>
	await HuntModel.findOne({
		endedAt: { $gte: since },
		state: { $in: ["won", "over"] },
	})
		.sort({ endedAt: -1 })
		.lean<HuntDoc>();

/** The moments between `since` and `now`; the win has its own post. */
export async function huntMoments(
	since: Date,
	now: Date,
	hunt?: { cards: readonly HuntCardDoc[]; doc: HuntDoc | null }
): Promise<HuntMoment[]> {
	const doc = hunt ? hunt.doc : await runningHunt();
	const all = doc
		? momentsOfRunning(doc, hunt?.cards ?? (await cardsOf(doc._id)))
		: [];
	const ended = await endedSince(since);
	if (ended?.state === "over" && ended.endedAt) {
		all.push({
			at: ended.endedAt,
			chat: "The Hunt is over. Nobody held a card, so its prize waits for the next hunt.",
			hunt: ended,
			key: `hunt:${ended.number}:over`,
			kind: "over",
		});
	}
	return all.filter(({ at }) => at >= since && at <= now);
}

const winText = (hunt: HuntDoc): string => {
	const cards = winnerCardsOf(hunt) ?? 0;
	const name = chatName(hunt.winner?.name);
	return cards >= HUNT_CARD_COUNT
		? `${name} has all nine cards and won The Hunt!`
		: `The Hunt is over. ${name} had the most cards, ${cards} of ${HUNT_CARD_COUNT}, and won!`;
};

/** What happened in the last five minutes, for the chat of every server. */
export async function huntNews(
	doc: HuntDoc | null,
	cards: readonly HuntCardDoc[],
	now: Date
): Promise<HuntNews[]> {
	const since = new Date(now.getTime() - HUNT_NEWS_SECONDS * 1000);
	const [moments, ended] = await Promise.all([
		huntMoments(since, now, { cards, doc }),
		endedSince(since),
	]);
	const news: HuntNews[] = moments.map(({ at, chat, key }) => ({
		at: unix(at),
		id: key,
		text: chat,
	}));
	if (ended?.state === "won" && ended.endedAt) {
		news.push({
			at: unix(ended.endedAt),
			id: `hunt:${ended.number}:won`,
			text: winText(ended),
		});
	}
	const found = cards.filter((card) => card.foundBy).length;
	for (const card of doc ? cards : []) {
		const name = huntCardName(card.card);
		if (card.foundAt && card.foundAt >= since) {
			news.push({
				at: unix(card.foundAt),
				id: `hunt:${card.foundPlacement}:found`,
				text: `${chatName(card.foundName)} found the ${name}! ${found} of ${HUNT_CARD_COUNT} cards are found.`,
			});
		}
		const place = card.placement;
		if (place?.confirmedAt && place.confirmedAt >= since) {
			const clue = cluesOf(place, now).clues[0]?.text;
			news.push({
				at: unix(place.confirmedAt),
				id: `hunt:${place.id}:out`,
				text: `The ${name} is hidden on one of our servers. ${clue ? `${clue}. ` : ""}More clues: titan.tf/hunt`,
			});
		}
	}
	return news.sort((a, b) => a.at - b.at).slice(-8);
}
