// The light a film is shot in: the set's own (a map brings the sun and the
// lamps of the place itself), or one of the stage's moods over it.
// No React here.

import type { LightId } from "@hype/tf-stage";

import type { Stand } from "./sfm-sets";

export const FILM_LIGHTS = [
	{ id: "own", name: "The set's own" },
	{ id: "studio", name: "Studio" },
	{ id: "noon", name: "Noon" },
	{ id: "dusk", name: "Dusk" },
	{ id: "spot", name: "Spotlight" },
] as const;

export type FilmLight = (typeof FILM_LIGHTS)[number]["id"];

export function lightOn(stand: Stand, light: FilmLight): LightId {
	return light === "own" ? stand.light : light;
}
