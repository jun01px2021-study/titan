import type { LegendPlayerStats } from "@hype/contracts/legends-stats";
import type { PlayerLevelsResponse } from "@hype/contracts/player-levels";
import type { PlayerSeasonsResponse } from "@hype/contracts/progression";
import type {
	Reputations,
	TradeReputation,
} from "@hype/contracts/trade-reputation";

import { apiGet } from "@/lib/api";
import { inTime } from "./in-time";

/** The Legends section of the Statistics tab (#870); null when the hunt is
 * off or the profile is private to the viewer. */
export function legendStatsOf(
	steamId: string
): Promise<LegendPlayerStats | null> {
	return apiGet<LegendPlayerStats>(`/api/legends/stats/players/${steamId}`, {
		unit: "hour",
	}).catch(() => null);
}

/** The page waits this long for them, then the browser asks as it did before. */
const WAIT_MS = 400;

/**
 * What the profile header used to ask for only after it was on screen. Each
 * can add a row to it, and everything below then moved down: the level chips,
 * the season rank badges and the trade score. A field is missing when its
 * read failed or took too long; its component then reads it itself.
 */
export interface ProfileLate {
	levels?: PlayerLevelsResponse;
	seasons?: PlayerSeasonsResponse;
	/** Null for a player without a trade score. */
	trade?: TradeReputation | null;
}

/** Reads all of it side by side, for the first HTML of the profile. */
export async function profileLateOf(steamId: string): Promise<ProfileLate> {
	const [levels, seasons, trade] = await Promise.all([
		inTime(
			apiGet<PlayerLevelsResponse>(`/api/social/profiles/${steamId}/levels`),
			WAIT_MS
		),
		inTime(
			apiGet<PlayerSeasonsResponse>(
				`/api/progression/seasons/players/${steamId}`
			),
			WAIT_MS
		),
		inTime(
			apiGet<Reputations>(`/api/market/reputation?players=${steamId}`).then(
				({ players }) => players[steamId] ?? null
			),
			WAIT_MS
		),
	]);
	return { levels, seasons, trade };
}
