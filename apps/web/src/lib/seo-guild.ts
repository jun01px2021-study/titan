/**
 * Titles and descriptions of a guild's log, results and invite pages (#435);
 * the guild's own page has guildSeo in seo-schema-social.ts. Pure.
 */
import type {
	GuildEvent,
	GuildLinkPreview,
} from "@hype/contracts/guild-social";
import type { GuildDetail, GuildSummary } from "@hype/contracts/guilds";

import {
	guildTitle,
	latestLines,
	openSeats,
	scoredSeason,
} from "@/lib/og/guild-model";
import { describe } from "@/lib/seo";
import { count, plural } from "@/lib/seo-schema-social";

interface PageText {
	description: string;
	title: string;
}

/** describe() drops brackets, so the tag goes in parentheses. */
const named = ({ name, tag }: GuildSummary) => `${name} (${tag})`;

const seatsTaken = ({ memberCap, memberCount }: GuildSummary) =>
	`${count(memberCount)} of ${count(memberCap)} members`;

/** /guilds/[tag]/activity: the guild and its latest lines. */
export function guildLogSeo(
	{ guild }: GuildDetail,
	events: readonly GuildEvent[]
): PageText {
	const lead = `The guild log of ${named(guild)} on titan.tf: ${seatsTaken(guild)}.`;
	const lines = latestLines(events).map(({ line }) => `${line}.`);
	return {
		description: describe([lead, ...lines].join(" ")),
		title: `Guild log · ${guildTitle(guild)}`,
	};
}

/** /guilds/[tag]/results: only the season numbers everyone may see. */
export function guildResultsSeo({ guild }: GuildDetail): PageText {
	const season = scoredSeason(guild);
	const facts = [seatsTaken(guild)];
	if (season) {
		facts.push(`season score ${count(Math.round(guild.seasonScore))}`);
		if (guild.position) {
			facts.push(`rank ${count(guild.position)} on the season board`);
		}
	}
	const when = season ? ` in Season ${season}` : "";
	return {
		description: describe(
			`The results of ${named(guild)}, a titan.tf guild${when}: ${facts.join(", ")}.`
		),
		title: `Last week · ${guildTitle(guild)}`,
	};
}

/** /guilds/invite/[code]: the guild the invite is to, never who made it. */
export function guildInviteSeo({ guild }: GuildLinkPreview): PageText {
	const seats = openSeats(guild);
	const room = seats > 0 ? plural(seats, "open seat") : "full right now";
	const lead = `You are invited to join ${named(guild)}, a titan.tf guild: ${seatsTaken(guild)}, ${room}.`;
	return {
		description: describe(`${lead} ${guild.description}`),
		title: `Join ${guildTitle(guild)}`,
	};
}
