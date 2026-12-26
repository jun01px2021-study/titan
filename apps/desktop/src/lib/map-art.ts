// A server row's picture on Home, the way the website's server list picks
// it (packages/site servers/modes.ts `coverOf`): the map's picture from the
// maps database, else the cover of the server's mode, bundled (web-assets.ts).
import { modeCover, modeOf } from "@hype/site/components/servers/modes";

import { type CARD_COVER, mapCoverArt, type TILE_COVER } from "./map-cover";
import type { Server } from "./types";
import { bundledArt } from "./web-assets";

/** The bundled cover of a server's mode, or null. */
export const modeArt = (
	server: Pick<Server, "state" | "tags">
): string | null => bundledArt(modeCover(modeOf(server).key));

/**
 * A server's picture: its map's from the maps database (`state.mapCover`,
 * sent by the API) as wide as its place needs, else its mode's (`modeArt`),
 * which also stands in while the first cannot load.
 */
export const serverArt = (
	server: Pick<Server, "state" | "tags">,
	width: typeof CARD_COVER | typeof TILE_COVER
): string | null =>
	server.state?.mapCover
		? mapCoverArt(server.state.mapCover, width)
		: modeArt(server);
