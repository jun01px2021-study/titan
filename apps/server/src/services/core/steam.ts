import type { SteamPlayerSummary } from "@hype/auth/plugins/steam";

/** A summary with the game the player is in, where Steam shows it. */
export interface SteamPlayerGame extends SteamPlayerSummary {
	/** Absent when in no game, or when the game details are private. */
	gameid?: string;
	/** `ip:port` of the game server being played on. */
	gameserverip?: string;
}

const SUMMARIES_URL =
	"https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/";

/** Steam persona names had `<` and `>` stripped in legacy; React escapes now, but keep names tidy. */
export const cleanPersonaName = (name: string): string =>
	name.replace(/[<>]/g, "").trim().slice(0, 64);

/** GetPlayerSummaries answers at most this many ids at once. */
export const STEAM_SUMMARIES_MAX = 100;

/** GetPlayerSummaries over HTTPS (legacy used plain http). Returns null on any failure. */
export async function fetchSteamSummaries(
	apiKey: string,
	steamIds: readonly string[],
	doFetch: typeof fetch = fetch
): Promise<SteamPlayerGame[] | null> {
	const url = new URL(SUMMARIES_URL);
	url.searchParams.set("key", apiKey);
	url.searchParams.set("steamids", steamIds.join(","));
	try {
		const res = await doFetch(url, { signal: AbortSignal.timeout(5000) });
		if (!res.ok) {
			return null;
		}
		const body = (await res.json()) as {
			response?: { players?: SteamPlayerGame[] };
		};
		return body.response?.players ?? null;
	} catch {
		return null;
	}
}

/** One player's summary; null on any failure. */
export async function fetchSteamSummary(
	apiKey: string,
	steamId: string,
	doFetch: typeof fetch = fetch
): Promise<SteamPlayerSummary | null> {
	const players = await fetchSteamSummaries(apiKey, [steamId], doFetch);
	return players?.find((p) => p.steamid === steamId) ?? null;
}
