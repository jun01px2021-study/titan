// The level chips' model (pure, unit tested): one answer of GET
// /api/social/profiles/:steamId/levels as the chips to show, in a fixed order.
import type { PlayerLevelsResponse } from "@hype/contracts/player-levels";
import { seasonLevelShown } from "@hype/contracts/season-level";

import type { LevelKind } from "./level-badge";

/** One of a player's levels, as a chip shows it. */
export interface PlayerLevel {
	/** Collector levels: everything collected. */
	complete?: boolean;
	kind: LevelKind;
	level: number;
	/** Season chip: the place on the running season's board (#808). */
	place?: number;
	/** Rebirths so far, for the badge window; no chip shows them (#1916). */
	rebirths?: number;
	/** Season chip with a place: the season's number. */
	season?: number;
}

/**
 * The season chip: its level, and its place on the board when it has one.
 * None until the player has a past season (#1323): before that the season
 * level only repeats the career level.
 */
function seasonChip(res: PlayerLevelsResponse): PlayerLevel | null {
	if (
		res.season === null ||
		!seasonLevelShown({ pastSeason: res.pastSeason, season: res.season })
	) {
		return null;
	}
	const rank = res.seasonRank;
	return rank && rank.place >= 1
		? {
				kind: "season",
				level: res.season,
				place: rank.place,
				season: rank.season,
			}
		: { kind: "season", level: res.season };
}

/** The chips for one answer of the levels read, in a fixed order. */
export function levelsFromResponse(res: PlayerLevelsResponse): PlayerLevel[] {
	const levels: (PlayerLevel | null)[] = [
		res.rebirths
			? { kind: "career", level: res.career, rebirths: res.rebirths }
			: { kind: "career", level: res.career },
		seasonChip(res),
		res.battlepass === null ? null : { kind: "pass", level: res.battlepass },
		res.items
			? { complete: res.items.complete, kind: "items", level: res.items.level }
			: null,
		res.cards
			? { complete: res.cards.complete, kind: "cards", level: res.cards.level }
			: null,
	];
	return levels.filter((l) => l !== null);
}
