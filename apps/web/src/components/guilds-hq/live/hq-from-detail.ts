// The HQ page from the real guild (GET /api/guilds/:tag). Real today: the
// guild (name, tag, colour, emblem, join mode, members, seats, creation
// date, description, guild XP, XP, hours and place), its owner, every member with rank,
// join date, level, XP and hours, and the viewer's rank. Everything in `HqLaterParts` is absent until the guild
// weekly system sends it; the HQ then carries it through unchanged.
import type { GuildDetail } from "@hype/contracts/guilds";

import type { GuildHq, HqMember, HqWeekly, MemberWeek } from "../types";

/**
 * What the HQ shows once the guild weekly system sends it: the activity
 * log, the contracts and the officers' pick, the rival, the season, the
 * board standing, the trophies, the week's clock and each member's week.
 * Every part is absent until then.
 */
export interface HqLaterParts extends Partial<HqWeekly> {
	/** Each member's week (points, days played, streak), by user id. */
	memberWeeks?: ReadonlyMap<string, MemberWeek>;
}

const iso = (ms: number): string => new Date(ms).toISOString();

export function hqFromDetail(
	detail: GuildDetail,
	later: HqLaterParts,
	nowMs: number,
	/** Guilds on the board ("of 24"); null when it could not be read. */
	boardTotal: number | null = null
): GuildHq {
	const { guild, viewer } = detail;
	const { memberWeeks, ...weekly } = later;
	const members: HqMember[] = detail.members.map((m) => {
		const week = memberWeeks?.get(m.userId);
		return {
			joinedAt: m.joinedAt,
			player: {
				avatar: m.avatar,
				name: m.name,
				nameColor: m.nameColor,
				steamId: m.steamId,
				userId: m.userId,
			},
			rank: m.rank,
			stats: {
				hours: m.hoursPlayed,
				level: m.level,
				rebirths: m.rebirths,
				xp: m.xp,
			},
			...(week ? { week } : {}),
		};
	});
	return {
		...weekly,
		guild: {
			color: guild.color,
			createdAt: guild.createdAt,
			description: guild.description,
			emblem: guild.emblem,
			guildXp: guild.guildXp,
			id: guild.id,
			joinMode: guild.joinMode,
			memberCount: guild.memberCount,
			name: guild.name,
			owner: guild.owner,
			pattern: guild.pattern,
			seats: guild.memberCap,
			tag: guild.tag,
		},
		members,
		now: iso(nowMs),
		totals: {
			hours: guild.playtimeHours,
			of: boardTotal,
			position: guild.position,
			seasonScore: guild.seasonScore,
			xp: guild.score,
		},
		viewer:
			viewer.rank && viewer.userId
				? { rank: viewer.rank, userId: viewer.userId }
				: null,
	};
}
