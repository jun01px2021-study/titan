"use client";

import type { PlayerSeasonsResponse } from "@hype/contracts/progression";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";

/** Badges next to a name; the rest are on the Seasons page. */
const SHOWN = 3;
/** Places change once a month: a profile opened again reuses the answer. */
const STALE_MS = 5 * 60_000;

/**
 * The places a player was paid for in the top 100 of past seasons, newest
 * first. Empty until the read answers, or when the player never finished in
 * the top 100 (or keeps the profile private). `initial` is the answer a page
 * already has from the server, so its first paint shows the badges.
 */
export function useSeasonRanks(
	steamId: string,
	initial?: PlayerSeasonsResponse
): PlayerSeasonsResponse["ranks"] {
	const seasons = useQuery({
		initialData: initial,
		queryFn: () =>
			api.get<PlayerSeasonsResponse>(
				`/api/progression/seasons/players/${encodeURIComponent(steamId)}`
			),
		queryKey: ["progression", "seasons", "players", steamId],
		retry: false,
		staleTime: STALE_MS,
	});
	return seasons.data?.ranks.slice(0, SHOWN) ?? [];
}
