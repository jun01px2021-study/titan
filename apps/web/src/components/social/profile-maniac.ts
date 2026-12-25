import type { PlayerTitles } from "@hype/contracts/titles";

import { apiGet } from "@/lib/api";

/** The titles behind a profile's Maniac card (#779); null when the read fails. */
export function maniacTitlesOf(steamId: string): Promise<PlayerTitles | null> {
	return apiGet<PlayerTitles>(`/api/titles/players/${steamId}`).catch(
		() => null
	);
}
