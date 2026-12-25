import type { HeldManiacTitle, PlayerTitles } from "@hype/contracts/titles";

import { apiGet } from "@/lib/api";

/** The Maniac titles a profile shows (#779); none when the read fails. */
export function maniacTitlesOf(steamId: string): Promise<HeldManiacTitle[]> {
	return apiGet<PlayerTitles>(`/api/titles/players/${steamId}`)
		.then((titles) => titles.maniac)
		.catch(() => []);
}
