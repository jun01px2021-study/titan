"use client";

// How the builder shows the merc: the light he stands in, and all of him or
// a close-up. Kept on the device for the next visit.

import type { LightId } from "@hype/tf-stage";

import { useStoredValue } from "@/hooks/use-stored-value";

const LIGHT_KEY = "titan:tf2-merc-light";
const CLOSE_KEY = "titan:tf2-merc-close-up";
const CLOSE = "1";

/** The stage's own moods, by the names Easy SFM gives them; the first is the
 * loadout screen's. */
export const MERC_LIGHTS = [
	{ id: "studio", name: "Studio" },
	{ id: "noon", name: "Noon" },
	{ id: "dusk", name: "Dusk" },
	{ id: "spot", name: "Spotlight" },
] as const satisfies readonly { id: LightId; name: string }[];

export type MercLight = (typeof MERC_LIGHTS)[number]["id"];

/** The light of a stored value; Studio for one there is no light for. */
export function mercLight(stored: string | null): MercLight {
	return MERC_LIGHTS.find(({ id }) => id === stored)?.id ?? MERC_LIGHTS[0].id;
}

export interface MercView {
	closeUp: boolean;
	light: MercLight;
	setCloseUp: (closeUp: boolean) => void;
	setLight: (light: MercLight) => void;
}

export function useMercView(): MercView {
	const [light, setLight] = useStoredValue(LIGHT_KEY);
	const [close, setClose] = useStoredValue(CLOSE_KEY);
	return {
		closeUp: close === CLOSE,
		light: mercLight(light),
		setCloseUp: (closeUp) => setClose(closeUp ? CLOSE : null),
		setLight: (next) => setLight(next === MERC_LIGHTS[0].id ? null : next),
	};
}
