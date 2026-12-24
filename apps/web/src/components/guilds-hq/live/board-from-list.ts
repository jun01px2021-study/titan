// The guild board from the real list (GET /api/guilds) and the viewer's own
// guild (GET /api/guilds/me). The weekly parts of a row (counted members,
// level, yesterday's place) stay absent: the API has none of them.
import type { GuildRankingBoard, GuildSummary } from "@hype/contracts/guilds";

import type { BoardRow, GuildsBoard } from "../types";

const boardRow = (
	guild: GuildSummary,
	board: GuildRankingBoard,
	position: number | null
): BoardRow => ({
	createdAt: guild.createdAt,
	guild: {
		color: guild.color,
		emblem: guild.emblem,
		guildXp: guild.guildXp,
		id: guild.id,
		name: guild.name,
		pattern: guild.pattern,
		tag: guild.tag,
	},
	hours: guild.playtimeHours,
	joinMode: guild.joinMode,
	memberCount: guild.memberCount,
	position,
	score: board === "all" ? guild.score : guild.seasonScore,
	seats: guild.memberCap,
});

/**
 * `board` picks the score a row shows: this season's (default) or all-time
 * XP. List positions come from the list; the viewer's own guild carries its
 * season place, so on the all-time board it keeps a place only when the
 * list holds it.
 */
export function boardFromList(
	items: readonly GuildSummary[],
	mine: GuildSummary | null,
	board: GuildRankingBoard = "season"
): GuildsBoard {
	const listed = mine ? items.find((g) => g.id === mine.id) : undefined;
	const minePosition =
		board === "season" ? (mine?.position ?? null) : (listed?.position ?? null);
	return {
		mine: mine ? boardRow(mine, board, minePosition) : null,
		rows: items.map((g) => boardRow(g, board, g.position)),
	};
}
