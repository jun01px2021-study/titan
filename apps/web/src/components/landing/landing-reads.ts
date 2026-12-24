// What the front page reads from the API, with the reads passed in (the home
// page passes the site's API reads and getFeatureSwitches), so the landing is
// tested without module mocks.
import type { FeatureSwitches } from "@hype/contracts/feature-switches";
import type { LegendsHunt } from "@hype/contracts/legends-hunt";
import type { MapWeek } from "@hype/contracts/map-week";

import type { HomeResponse } from "@/components/core/types";
import type { BrowserResponse } from "@/components/servers/types";

export interface LandingReads {
	/** The home counters (null when the API has none). */
	home: () => Promise<HomeResponse | null>;
	/** The open legend hunt (null while none is on); left out, no strip. */
	legends?: () => Promise<LegendsHunt | null>;
	/** The map of the week (null while there is none); left out, no card. */
	mapWeek?: () => Promise<MapWeek | null>;
	/** The server browser's list. */
	servers: () => Promise<BrowserResponse>;
	/** The API's feature switches; a failed read already answers all off. */
	switches: () => Promise<FeatureSwitches>;
}

/** The signed-in player reading the landing at /about. */
export interface LandingViewer {
	steamId: string | null;
}

/** The front page: its reads, and whether the casino and arcade show. */
export interface LandingProps {
	/**
	 * False for a player who said they are under 18 (the arcade is 18+): the
	 * "Risk it" chapter is left out.
	 */
	arcade?: boolean;
	reads: LandingReads;
	/**
	 * Signed in (only /about renders the landing then): the sign-in buttons
	 * become links to the player's own pages. Absent or null: a visitor.
	 */
	viewer?: LandingViewer | null;
}

export interface LandingData {
	home: HomeResponse | null;
	legends: LegendsHunt | null;
	mapWeek: MapWeek | null;
	servers: BrowserResponse | null;
	switches: FeatureSwitches;
}

async function orNull<T>(read: () => Promise<T | null>): Promise<T | null> {
	try {
		return await read();
	} catch {
		return null;
	}
}

/**
 * Every read at once. A failed home or server read is null, so the hero
 * leaves the figure out and the live board says no server is reporting.
 */
export async function readLanding(reads: LandingReads): Promise<LandingData> {
	const [home, legends, mapWeek, servers, switches] = await Promise.all([
		orNull(reads.home),
		reads.legends ? orNull(reads.legends) : null,
		reads.mapWeek ? orNull(reads.mapWeek) : null,
		orNull(reads.servers),
		reads.switches(),
	]);
	return { home, legends, mapWeek, servers, switches };
}
