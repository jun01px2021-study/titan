// The Hunt in the events channel of Discord: its start, its last days, its
// end, a card that is back in play (#2027), and the win (#387). The minute
// job posts them: the key makes each one message, however often the job runs.
import {
	HUNT_CARD_COUNT,
	HUNT_GEMS,
	HUNT_PATH,
	HUNT_TITLE_TEXT,
} from "@hype/contracts/hunt";
import { HuntModel } from "@hype/db";

import { cardMessage } from "../discord-feeds/card";
import { postToFeed } from "../discord-feeds/post";
import { discordText } from "../discord-feeds/text";
import { type HuntDoc, itemsById, winnerCardsOf } from "./hunts";
import { type HuntMoment, huntMoments, unix } from "./news";

/** A win older than this is no news. */
const NEWS_MS = 24 * 60 * 60_000;
/** The job was away longer than this: a moment before that is no news. */
const MOMENT_MS = 60 * 60_000;

type Post = typeof postToFeed;

/** "Item, 2,000 gems and the title Hunt Winner". */
async function winsText(hunt: HuntDoc): Promise<string> {
	const items = await itemsById([hunt.prizeItemId]);
	const prize = items.get(String(hunt.prizeItemId));
	const wins = [
		prize ? discordText(prize.name, 100) : null,
		`${HUNT_GEMS.toLocaleString("en-US")} gems`,
	].filter(Boolean);
	return `${wins.join(", ")} and the title ${HUNT_TITLE_TEXT}`;
}

const MOST =
	"If nobody has all nine by then, the player with the most cards wins";

/** The headline and the text of a moment. */
async function momentText({
	chat,
	hunt,
	kind,
}: HuntMoment): Promise<{ description: string; title: string }> {
	const name = discordText(hunt.name, 80);
	const ends = hunt.endsAt
		? ` It ends <t:${unix(hunt.endsAt)}:f>. ${MOST}.`
		: "";
	switch (kind) {
		case "start":
			return {
				description: `Nine cards are hidden on our servers, one at a time. The first player with all nine wins ${await winsText(hunt)}.${ends}`,
				title: `${name} has started`,
			};
		case "3days":
			return {
				description: `The prize: ${await winsText(hunt)}.${ends}`,
				title: `${name} ends in 3 days`,
			};
		case "lastday":
			return {
				description: `The prize: ${await winsText(hunt)}.${ends}`,
				title: `The last day of ${name}`,
			};
		case "over":
			return {
				description:
					"Nobody held a card at the end, so nobody won. The prize waits for the next hunt.",
				title: `${name} is over`,
			};
		default:
			return {
				description:
					"It will be hidden on one of our servers again, with new clues.",
				title: chat,
			};
	}
}

/** Posts what happened in the last hour; the keys of those moments. */
export async function announceHunt(
	now: Date = new Date(),
	post: Post = postToFeed
): Promise<string[]> {
	const since = new Date(now.getTime() - MOMENT_MS);
	const moments = await huntMoments(since, now);
	for (const moment of moments) {
		// biome-ignore lint/performance/noAwaitInLoops: in order, and Discord counts posts per minute
		const text = await momentText(moment);
		await post(
			"events",
			moment.key,
			cardMessage({ author: "The Hunt", url: HUNT_PATH, ...text }),
			{ staleAt: new Date(moment.at.getTime() + NEWS_MS) }
		);
	}
	return moments.map(({ key }) => key);
}

/** The message about the last win; the number of its hunt, or null. */
export async function announceWin(
	now: Date = new Date(),
	post: Post = postToFeed
): Promise<number | null> {
	const hunt = await HuntModel.findOne({
		endedAt: { $gt: new Date(now.getTime() - NEWS_MS) },
		state: "won",
	})
		.sort({ endedAt: -1 })
		.lean<HuntDoc>();
	if (!(hunt?.winner && hunt.endedAt)) {
		return null;
	}
	const cards = winnerCardsOf(hunt) ?? HUNT_CARD_COUNT;
	const name = discordText(hunt.winner.name || "A player", 64);
	const how =
		cards >= HUNT_CARD_COUNT
			? "was the first with all nine cards"
			: `had the most cards when the time was up, ${cards} of ${HUNT_CARD_COUNT},`;
	await post(
		"events",
		`hunt:${hunt.number}:won`,
		cardMessage({
			author: "The Hunt",
			description: `${name} ${how} and wins ${await winsText(hunt)}.`,
			title: `${name} won ${discordText(hunt.name, 80)}`,
			url: HUNT_PATH,
		}),
		{ staleAt: new Date(hunt.endedAt.getTime() + NEWS_MS) }
	);
	return hunt.number;
}
