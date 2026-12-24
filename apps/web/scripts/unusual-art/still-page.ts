/** What render-unusual-art-page.ts puts on its window for the script. */
export interface StillPage {
	ready?: boolean;
	/** A webp of the effect, base64; null when it draws nothing. */
	still: (wanted: {
		effect: number;
		height: number;
		/** Seconds after the moment an avatar starts it at. */
		later: number;
		quality: number;
		width: number;
	}) => Promise<string | null>;
}
