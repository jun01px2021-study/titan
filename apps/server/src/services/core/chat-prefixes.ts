// The chat prefixes a player has to earn (#814): season place, best season
// place, rebirths, guild tag and season badge. Each is ready text with its
// colour, sent to the game as `social.prefixes` and shown by titan-chat; an
// empty text means the player has none, and then the website, the !settings
// menu and the game API do not let them pick it.
import type { ChatPrefixNeed } from "@hype/contracts/player-settings";
import type { SeasonBadgeKind } from "@hype/contracts/progression";
import { rebirthMark } from "@hype/contracts/rebirth";
import { type mongoose, SeasonBadgeModel, SeasonStandingModel } from "@hype/db";

import { guildTagOfUser } from "../guilds/tags";
import { LIVE_TTL_MS } from "../progression/seasons/leaderboard";
import { latestSeason } from "../progression/seasons/seasons";
import { standingOf } from "../progression/seasons/standing";
import { seasonTitleOf } from "../progression/seasons/titles";
import { cached } from "../stats/cache";

/** What a prefix shows, and its colour as six hex digits. */
export interface PrefixText {
	color: string;
	text: string;
}

export type ChatPrefixTexts = Record<ChatPrefixNeed, PrefixText>;

/** The Profile fields the texts come from. */
export interface PrefixPlayer {
	rebirth?: { count?: number | null } | null;
	steamId: string;
	userId: mongoose.Types.ObjectId | null;
}

const NONE: PrefixText = { color: "", text: "" };
/** A place outside the top 100, and the season level badges: the chat's grey. */
const PLAIN = "C8CBC2";

/** The best badge first; of one kind the newest season counts. */
const BADGES: readonly { kind: SeasonBadgeKind; rank?: number }[] = [
	{ kind: "top1", rank: 1 },
	{ kind: "top10", rank: 10 },
	{ kind: "top100", rank: 100 },
	{ kind: "level50" },
	{ kind: "level30" },
	{ kind: "level15" },
	{ kind: "level5" },
];

/** The colour of a season place: the one of the title it gives (gold, blue, green). */
const placeColor = (season: number, rank: number | undefined): string =>
	(rank === undefined ? null : seasonTitleOf(season, rank)?.color) ?? PLAIN;

/** "#12 S3": a place in Season 3; none for a player left out of it (rank 0). */
export const placeText = (
	place: { rank: number; season: number } | null | undefined
): PrefixText =>
	place && place.rank > 0
		? {
				color: placeColor(place.season, place.rank),
				text: `#${place.rank.toLocaleString("en-US")} S${place.season}`,
			}
		: NONE;

/** The label of the best season badge, such as "Season 3 top 10". */
export function badgeText(
	badges: readonly { kind: SeasonBadgeKind; label: string; season: number }[]
): PrefixText {
	for (const { kind, rank } of BADGES) {
		const [newest] = badges
			.filter((badge) => badge.kind === kind)
			.sort((a, b) => b.season - a.season);
		if (newest) {
			return { color: placeColor(newest.season, rank), text: newest.label };
		}
	}
	return NONE;
}

/** Rebirth colours, the ones of the R mark in the level tag (titan/level.inc). */
const REBIRTH_COLORS = ["4B69FF", "8847FF", "D32CE6", "EB4B4B"];

export function rebirthText(count: number | null | undefined): PrefixText {
	const mark = rebirthMark(count);
	if (!(mark && count)) {
		return NONE;
	}
	if (count >= 10) {
		return { color: "FF8C1A", text: mark };
	}
	return { color: REBIRTH_COLORS[count - 1] ?? "E4AE39", text: mark };
}

/** The season part, kept a minute like the live season boards. */
const seasonTexts = (steamId: string) =>
	cached(`seasons:prefixes:${steamId}`, LIVE_TTL_MS, async () => {
		const [season, best, badges] = await Promise.all([
			latestSeason(),
			SeasonStandingModel.findOne({ steamId }, { rank: 1, season: 1 })
				.sort({ rank: 1, season: -1 })
				.lean<{ rank: number; season: number }>(),
			SeasonBadgeModel.find({ steamId }, { kind: 1, label: 1, season: 1 }).lean<
				{ kind: SeasonBadgeKind; label: string; season: number }[]
			>(),
		]);
		return {
			seasonBadge: badgeText(badges),
			seasonHigh: placeText(best),
			seasonRank: placeText(
				season ? await standingOf(season, { steamId }) : null
			),
		};
	});

/** What each earned prefix shows for this player. */
export async function chatPrefixTexts(
	player: PrefixPlayer
): Promise<ChatPrefixTexts> {
	const [guild, season] = await Promise.all([
		player.userId ? guildTagOfUser(player.userId) : null,
		seasonTexts(player.steamId),
	]);
	return {
		guild: guild
			? {
					color: guild.color.replace("#", "").toUpperCase(),
					text: guild.tag,
				}
			: NONE,
		rebirth: rebirthText(player.rebirth?.count),
		...season,
	};
}

/** The prefixes this player has, for `SettingsViewer.held`. */
export async function heldPrefixesOf(
	player: PrefixPlayer
): Promise<ReadonlySet<ChatPrefixNeed>> {
	const texts = Object.entries(await chatPrefixTexts(player));
	return new Set(
		texts
			.filter(([, { text }]) => text !== "")
			.map(([need]) => need as ChatPrefixNeed)
	);
}
