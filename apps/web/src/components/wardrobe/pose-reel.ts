// Which moments of a pose its tile shows (pose-booth.ts draws them,
// pose-figure.tsx plays them): the moving one as a short row of pictures, each
// other one as a single still. Plain numbers.

/** How often a moving tile changes its picture. */
export const REEL_MS = 100;
/** The most pictures of one pose: 4.5 seconds. */
const MOST = 45;
/** The moment that says most, over the length of an act: most taunts start and
 * end with him standing. */
const PEAK = 0.4;

/** The moments drawn of an act of this length, as parts of it (0 to 1): all of
 * it, or of a long one the seconds around its peak. A held one has one. */
export function reelParts(seconds: number, moves: boolean): number[] {
	const all = Math.round((seconds * 1000) / REEL_MS);
	if (!(moves && all > 1)) {
		return [0];
	}
	const count = Math.min(all, MOST);
	const from = PEAK * (1 - count / all);
	return Array.from({ length: count }, (_, at) => from + at / all);
}

/** The picture that stands for them all while the tile is still. */
export const stillFrame = (frames: number): number => Math.floor(frames * PEAK);
