/** One drawn moment, cut to what is in it: straight RGBA, base64. */
export interface Cut {
	data: string;
	/** Whether the figure runs into the edge of the canvas. */
	edge: boolean;
	height: number;
	width: number;
	x: number;
	y: number;
}

/** What render-wardrobe-art-page.ts puts on its window for the script. */
export interface ArtPage {
	/** Moves the clock on and draws; null when nothing is in view. */
	draw: (ms: number) => Cut | null;
	failed?: string;
	/** Stands the figure of `?item=` on the canvas. */
	ready?: boolean;
}
