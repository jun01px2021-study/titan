/** What the graphics card moves on its own; the page does nothing for it. */
const FREE = new Set([
	"backdropFilter",
	"filter",
	"opacity",
	"rotate",
	"scale",
	"transform",
	"translate",
]);
/** Not properties: what `getKeyframes()` says about the keyframe itself. */
const ABOUT = new Set(["composite", "computedOffset", "easing", "offset"]);
/** Colours that change; the eye sees no steps in a change this slow. */
const COLOUR = /color$/i;

const isOwnWork = (key: string) => !(ABOUT.has(key) || FREE.has(key));

/**
 * Whether the graphics card moves all of this on its own. The browser gives
 * such an element a layer of its own for that.
 */
export const movesAlone = (keys: readonly string[]): boolean =>
	!keys.some(isOwnWork);

/** Steps a second for a colour, or for a loop of 10 seconds and longer. */
const SLOW_FPS = 12;
/** Steps a second for the rest. */
const FPS = 30;
const LONG_MS = 10_000;
/** A shorter loop is too fast to do in steps. */
const SHORTEST_MS = 2000;

/**
 * The easing that makes an endless animation move in a few small steps a
 * second, or null to leave it as it is. A colour or a background position
 * cannot be moved by the graphics card: the page works out the styles and
 * paints again for every picture, 60 times a second. A profile with 40 item
 * tiles, each with a rule that slowly changes colour, did nothing else (#1459).
 */
export function pacedEasing(
	ms: number,
	keys: readonly string[]
): string | null {
	const moved = keys.filter(isOwnWork);
	if (moved.length === 0 || !Number.isFinite(ms) || ms < SHORTEST_MS) {
		return null;
	}
	const slow = ms >= LONG_MS || moved.every((key) => COLOUR.test(key));
	return `steps(${Math.round((ms / 1000) * (slow ? SLOW_FPS : FPS))})`;
}
