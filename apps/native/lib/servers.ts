// What the server screens say about a server. Platform-free (bun-tested).
import type { ServerView } from "./types";

const PLACE_CODE = /^[A-Z]{2,3}$/;

/**
 * Where the server's machine runs ("VA", "DE", "HK"): its registry country
 * code, else its region. The rule of `serverPlaceCode`
 * (@hype/game-contract/server-places), which this app does not depend on.
 */
export function placeOf(
	server: Pick<ServerView, "countryId" | "region">
): string {
	const country = server.countryId.trim().toUpperCase();
	return PLACE_CODE.test(country) ? country : server.region;
}
