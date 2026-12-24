// The win of a hunt (#387) in the events channel of Discord. The minute job
// posts it: the key makes it one message, however often the job runs.
import { HUNT_GEMS, HUNT_PATH, HUNT_TITLE_TEXT } from "@hype/contracts/hunt";
import { HuntModel } from "@hype/db";

import { cardMessage } from "../discord-feeds/card";
import { postToFeed } from "../discord-feeds/post";
import { discordText } from "../discord-feeds/text";
import { type HuntDoc, itemsById } from "./hunts";

/** A win older than this is no news. */
const NEWS_MS = 24 * 60 * 60_000;

/** The message about the last win; the number of its hunt, or null. */
export async function announceWin(
	now: Date = new Date(),
	post: typeof postToFeed = postToFeed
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
	const prize = (await itemsById([hunt.prizeItemId])).get(
		String(hunt.prizeItemId)
	);
	const name = discordText(hunt.winner.name || "A player", 64);
	const wins = [
		prize ? discordText(prize.name, 100) : null,
		`${HUNT_GEMS.toLocaleString("en-US")} gems`,
		`the title ${HUNT_TITLE_TEXT}`,
	].filter(Boolean);
	await post(
		"events",
		`hunt:${hunt.number}:won`,
		cardMessage({
			author: "The Hunt",
			description: `${name} was the first with all nine cards and wins ${wins.slice(0, -1).join(", ")} and ${wins.at(-1)}.`,
			title: `${name} won ${discordText(hunt.name, 80)}`,
			url: HUNT_PATH,
		}),
		{ staleAt: new Date(hunt.endedAt.getTime() + NEWS_MS) }
	);
	return hunt.number;
}
