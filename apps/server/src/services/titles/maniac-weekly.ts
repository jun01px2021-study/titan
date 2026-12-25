// The new Maniacs of a week in one Discord post (#779): who got a Maniac title
// from Monday to Sunday (UTC) and still holds it. Nobody is pinged. Only
// players who may be shown in Discord are named (maniac-sharing.ts); the
// others are not mentioned or counted. A week with nobody to name has no post.
//
// It goes to the community channel of the activity posts (feed "activity",
// discord-feeds/webhooks.ts), once a week: the post's key is the week. Off
// while the Maniac titles are off.
import { MANIAC_TITLES } from "@hype/contracts/maniac-titles";
import { type mongoose, TitleGrantModel } from "@hype/db";

import { cardMessage } from "../discord-feeds/card";
import {
	type PostDeps,
	type PostResult,
	postToFeed,
} from "../discord-feeds/post";
import { discordText } from "../discord-feeds/text";
import { MANIAC_SOURCE } from "./maniac";
import { maniacSettings } from "./maniac-settings";
import { sharingPlayers } from "./maniac-sharing";
import { addDays, DAY_MS, dayStart, weekPeriod, weekStartKey } from "./periods";

/** Names shown per title; the rest is a number. */
const NAMES_SHOWN = 10;
const NAME_MAX = 40;
/** Room for the titles; a card holds 4000 characters. */
const LIST_MAX = 3600;
/** A run missed on Monday is made up for on Tuesday, not later. */
const POST_DAYS = 2;

export interface WeeklyManiacs {
	/** Players named, each counted once. */
	players: number;
	/** none: nobody to name, or not the day. off: switched off, or no channel. */
	post: PostResult | "none";
}

interface Line {
	names: string[];
	title: string;
}

/** The titles won in the week from `monday`, with the names to show. */
async function weekLines(
	monday: string,
	now: Date
): Promise<{ lines: Line[]; players: number }> {
	const { end, start } = weekPeriod(monday);
	const grants = await TitleGrantModel.find(
		{
			grantedAt: { $gte: start, $lt: end },
			key: { $in: MANIAC_TITLES.map((title) => title.key) },
			removedAt: { $type: "null" },
			source: MANIAC_SOURCE,
		},
		{ key: 1, userId: 1 }
	)
		.sort({ grantedAt: 1, _id: 1 })
		.lean<{ key: string; userId: mongoose.Types.ObjectId }[]>();
	const names = await sharingPlayers(
		grants.map((grant) => grant.userId),
		now
	);
	const byKey = Map.groupBy(grants, (grant) => grant.key);
	const lines = MANIAC_TITLES.map((title) => ({
		names: (byKey.get(title.key) ?? []).flatMap(
			(grant) => names.get(String(grant.userId)) ?? []
		),
		title: title.name,
	})).filter((line) => line.names.length > 0);
	return { lines, players: names.size };
}

function lineText({ names, title }: Line): string {
	const shown = names
		.slice(0, NAMES_SHOWN)
		.map((name) => discordText(name, NAME_MAX))
		.join(", ");
	const more = names.length - NAMES_SHOWN;
	const rest = more > 0 ? ` and ${more} more` : "";
	return `**${title}:** ${shown}${rest}`;
}

/** The lines that fit, and how many titles are left out. */
function listText(lines: readonly Line[]): string {
	const kept: string[] = [];
	let length = 0;
	for (const line of lines) {
		const text = lineText(line);
		length += text.length + 1;
		if (length > LIST_MAX) {
			break;
		}
		kept.push(text);
	}
	const left = lines.length - kept.length;
	if (left > 0) {
		kept.push(`Titles not shown: ${left}`);
	}
	return kept.join("\n");
}

/** Posts the new Maniacs of the week that ended last. Once per week. */
export async function postWeeklyManiacs(
	now = new Date(),
	deps: PostDeps = {}
): Promise<WeeklyManiacs> {
	const { settings } = await maniacSettings();
	if (!settings.enabled) {
		return { players: 0, post: "off" };
	}
	const thisWeek = weekStartKey(now);
	const sinceMonday = now.getTime() - dayStart(thisWeek).getTime();
	if (sinceMonday >= POST_DAYS * DAY_MS) {
		return { players: 0, post: "none" };
	}
	const monday = addDays(thisWeek, -7);
	const { lines, players } = await weekLines(monday, now);
	if (lines.length === 0) {
		return { players: 0, post: "none" };
	}
	const post = await postToFeed(
		"activity",
		`maniacs:${monday}`,
		cardMessage({
			description: `${listText(lines)}\n\nTo be named here, link your Discord and run \`/sharing state:On\`.`,
			title: "New Maniacs of the week",
			url: "/docs/community/titles#maniac-titles",
		}),
		{},
		{ now, ...deps }
	);
	return { players, post };
}
