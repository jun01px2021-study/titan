/**
 * What the share cards of the guild pages show (#435): the guild, its log,
 * its season and an invite to it. Pure; guild-load.ts reads the data.
 */
import { plainPlayerName, plainText } from "@hype/contracts/colour-codes";
import type {
	GuildEvent,
	GuildEventKind,
	GuildLinkPreview,
} from "@hype/contracts/guild-social";
import type { GuildDetail, GuildSummary } from "@hype/contracts/guilds";
import { GUILD_RANK_LABELS } from "@hype/contracts/guilds-limits";
import { normalizeQuality } from "@hype/contracts/items";

import { formatNumber } from "@/lib/format";

import type { DetailArt, DetailCardModel } from "./detail-card";
import { countOf } from "./text";

type Facts = NonNullable<DetailCardModel["facts"]>;

const LOG_LINES = 3;
/** The API's name for an account that is gone. */
const NOBODY = "Unknown";

/**
 * The log lines a shared card repeats. Who left, was removed or lost a rank
 * stays on the page.
 */
const LOG_WORDS: Partial<Record<GuildEventKind, string>> = {
	founded: "founded the guild",
	joined: "joined the guild",
	owner: `is the new ${GUILD_RANK_LABELS.owner}`,
	promoted: `is now an ${GUILD_RANK_LABELS.officer}`,
};

const DAY = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	timeZone: "UTC",
});

export const guildTitle = ({
	name,
	tag,
}: Pick<GuildSummary, "name" | "tag">): string => `[${tag}] ${name}`;

const flagArt = ({
	color,
	emblem,
	guildXp,
	id,
	name,
	pattern,
	tag,
}: GuildSummary): DetailArt => ({
	flag: { color, emblem, guildXp, id, name, pattern, tag },
	kind: "flag",
});

const members = ({ memberCount }: GuildSummary): Facts[number] => ({
	label: memberCount === 1 ? "Member" : "Members",
	value: formatNumber(memberCount),
});

/** The season the guild has scored in; null before its first points. */
export const scoredSeason = (guild: GuildSummary): number | null =>
	guild.season && guild.seasonScore > 0 ? guild.season : null;

/** Its place on the season board, once it has scored. */
const rank = (guild: GuildSummary): Facts =>
	scoredSeason(guild) && guild.position
		? [{ label: "Season rank", value: `#${formatNumber(guild.position)}` }]
		: [];

/** The season score, or all XP so far for a guild without one. */
function score(guild: GuildSummary): Facts {
	if (scoredSeason(guild)) {
		return [{ label: "Season score", value: formatNumber(guild.seasonScore) }];
	}
	return guild.score > 0
		? [{ label: "Total XP", value: formatNumber(guild.score) }]
		: [];
}

/** "12 members, #4 in Season 2", for alt text. */
function inShort(guild: GuildSummary): string {
	const size = countOf(guild.memberCount, "member");
	const season = scoredSeason(guild);
	return season && guild.position
		? `${size}, #${formatNumber(guild.position)} in Season ${season}`
		: size;
}

/** /guilds/[tag] */
export function guildCard({ guild }: GuildDetail): DetailCardModel {
	const title = guildTitle(guild);
	return {
		alt: `${title}, a player guild on titan.tf: ${inShort(guild)}`,
		art: flagArt(guild),
		facts: [members(guild), ...rank(guild), ...score(guild)],
		kind: "Guild",
		text: plainText(guild.description).trim() || null,
		title,
	};
}

/** "Vex found Legendary Scattergun"; null for a line the card leaves out. */
function logLine({ drop, kind, player }: GuildEvent): string | null {
	const name = plainPlayerName(player?.name);
	if (!name || name === NOBODY) {
		return null;
	}
	if (kind === "drop" && drop) {
		const { name: item, quality } = drop.item;
		const how = drop.how === "unbox" ? "unboxed" : "found";
		return `${name} ${how} ${normalizeQuality(quality) ?? quality} ${plainText(item)}`;
	}
	const words = LOG_WORDS[kind];
	return words ? `${name} ${words}` : null;
}

/** The newest lines of the log that a shared card repeats, newest first. */
export const latestLines = (
	events: readonly GuildEvent[]
): { at: string; line: string }[] =>
	events
		.flatMap((event) => {
			const line = logLine(event);
			return line ? [{ at: event.at, line }] : [];
		})
		.slice(0, LOG_LINES);

/** /guilds/[tag]/activity */
export function guildLogCard(
	{ guild }: GuildDetail,
	events: readonly GuildEvent[]
): DetailCardModel {
	const title = guildTitle(guild);
	const lines = latestLines(events);
	const [newest] = lines;
	const latest = newest
		? [{ label: "Latest", value: DAY.format(new Date(newest.at)) }]
		: [];
	return {
		alt: `The guild log of ${title} on titan.tf: ${inShort(guild)}`,
		art: flagArt(guild),
		facts: [members(guild), ...latest, ...rank(guild)],
		kind: "Guild log",
		text: lines.map(({ line }) => `${line}.`).join(" ") || null,
		title: `Latest from ${title}`,
	};
}

/** /guilds/[tag]/results: the season, which everyone may see. */
export function guildResultsCard({ guild }: GuildDetail): DetailCardModel {
	const title = guildTitle(guild);
	const season = scoredSeason(guild);
	const base = {
		alt: `The results of ${title} on titan.tf: ${inShort(guild)}`,
		art: flagArt(guild),
		kind: "Guild results",
	};
	if (!season) {
		return {
			...base,
			facts: [members(guild), ...score(guild)],
			text: "No season score yet.",
			title,
		};
	}
	const contracts =
		guild.seasonPoints > 0
			? { label: "Contract points", value: formatNumber(guild.seasonPoints) }
			: members(guild);
	return {
		...base,
		facts: [...rank(guild), ...score(guild), contracts],
		text: "Members' season XP plus the points of the guild's weekly contracts.",
		title: `${title} in Season ${season}`,
	};
}

/** Seats nobody has taken; 0 when the guild is full. */
export const openSeats = ({ memberCap, memberCount }: GuildSummary): number =>
	Math.max(0, memberCap - memberCount);

/**
 * /guilds/invite/[code]: who the invite is to, never who made it. Null once
 * the link has run out or is used up.
 */
export function guildInviteCard(
	{ expiresAt, guild, usesLeft }: GuildLinkPreview,
	now: number
): DetailCardModel | null {
	if (usesLeft === 0 || !(new Date(expiresAt).getTime() > now)) {
		return null;
	}
	const title = `Join ${guildTitle(guild)}`;
	const seats = openSeats(guild);
	const room = seats > 0 ? countOf(seats, "open seat") : "full right now";
	return {
		alt: `${title} on titan.tf: ${countOf(guild.memberCount, "member")}, ${room}`,
		art: flagArt(guild),
		facts: [
			members(guild),
			{
				label: seats === 1 ? "Open seat" : "Open seats",
				value: seats > 0 ? formatNumber(seats) : "None",
			},
		],
		kind: "Guild invite",
		text:
			plainText(guild.description).trim() ||
			"You are invited to join this guild on titan.tf.",
		title,
	};
}
