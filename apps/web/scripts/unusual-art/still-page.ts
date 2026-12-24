import type { DrawnEffect } from "@hype/contracts/drawn-effects";

/** What render-unusual-art-page.ts puts on its window for the script. */
export interface StillPage {
	ready?: boolean;
	/** A webp of the effect, base64; null when it draws nothing. */
	still: (wanted: {
		/** TF2's number of it, or the name of one we drew ourselves. */
		effect: DrawnEffect | number;
		height: number;
		/** Seconds after the moment an avatar starts it at; for TF2's own. */
		later: number;
		quality: number;
		width: number;
	}) => Promise<string | null>;
}
