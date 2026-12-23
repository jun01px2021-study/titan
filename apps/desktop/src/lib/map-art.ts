// A server row's picture on Home, the way the website's server list picks
// it (apps/web servers/modes.ts `coverOf`): the map's picture from the maps
// database, else the cover of the server's mode. The mode covers are bundled
// from apps/web/public at build time, so there is no second copy in the repo
// and they show offline.
import { modeCover, modeOf } from "../../../web/src/components/servers/modes";
import type { ServerView } from "../../../web/src/components/servers/types";
import type { Server } from "./types";

const PUBLIC = "../../../web/public";

const FILES = import.meta.glob<string>(
	"../../../web/public/servers/covers/*.webp",
	{ eager: true, import: "default", query: "?url" }
);

/** The bundled cover of a server's mode, or null. */
export function modeArt(server: Pick<Server, "state" | "tags">): string | null {
	// modeOf reads the tags, the map and the mission; the launcher's server
	// has no mission, and Machine Attacks servers are tagged.
	const view = {
		state: server.state ? { ...server.state, mission: "" } : null,
		tags: server.tags,
	} as unknown as Pick<ServerView, "state" | "tags">;
	return FILES[`${PUBLIC}${modeCover(modeOf(view).key)}`] ?? null;
}

/**
 * A server's picture: its map's from the maps database (`state.mapCover`,
 * sent by the API), else its mode's (`modeArt`), which also stands in while
 * the first cannot load.
 */
export const serverArt = (
	server: Pick<Server, "state" | "tags">
): string | null => server.state?.mapCover ?? modeArt(server);
