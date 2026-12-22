// A server row's picture on Home, the way the website's server list picks
// it (apps/web servers/modes.ts `coverOf`): the map's picture from the maps
// database, else the stock picture of the map, else the cover of the
// server's mode. The stock files are bundled from apps/web/public at build
// time, so there is no second copy in the repo and they show offline.
import {
	mapFileName,
	mapPicture,
} from "../../../web/src/components/servers/map-pictures";
import { modeCover, modeOf } from "../../../web/src/components/servers/modes";
import type { ServerView } from "../../../web/src/components/servers/types";
import type { Server } from "./types";

const PUBLIC = "../../../web/public";

const FILES = import.meta.glob<string>(
	[
		"../../../web/public/servers/stock/*.webp",
		"../../../web/public/servers/covers/*.webp",
		"../../../web/public/servers/menu/{2fort,gravelpit,upward}-1280.webp",
		"../../../web/public/arcade/farm/tf2/harvest-day-1280.webp",
	],
	{ eager: true, import: "default", query: "?url" }
);

/** The website's picture path (`/servers/...`) to its bundled URL, or null. */
export const bundled = (path: string | null): string | null =>
	path ? (FILES[`${PUBLIC}${path}`] ?? null) : null;

/**
 * The bundled picture of a server's map, else of its mode, else null. The
 * loading-screen shot comes first: the site's main menu pictures of 2Fort
 * and Upward are faded sepia, too pale at row size.
 */
export function stockArt(
	server: Pick<Server, "state" | "tags">
): string | null {
	const map = server.state?.map;
	// modeOf reads the tags, the map and the mission; the launcher's server
	// has no mission, and Machine Attacks servers are tagged.
	const view = {
		state: server.state ? { ...server.state, mission: "" } : null,
		tags: server.tags,
	} as unknown as Pick<ServerView, "state" | "tags">;
	const stock = map ? `/servers/stock/${mapFileName(map)}.webp` : null;
	return (
		bundled(stock) ??
		bundled(mapPicture(map)) ??
		bundled(modeCover(modeOf(view).key))
	);
}

/**
 * A server's picture: its map's from the maps database (`state.mapCover`,
 * sent by the API), else the bundled one (`stockArt`), which also stands in
 * while the first cannot load.
 */
export const serverArt = (
	server: Pick<Server, "state" | "tags">
): string | null => server.state?.mapCover ?? stockArt(server);
