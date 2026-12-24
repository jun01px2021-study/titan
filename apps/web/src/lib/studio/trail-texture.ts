// The texture of a Trail item. The game (titan-effects, and the trail scene of
// components/tf2-scene) lays it along the trail: across the picture is across
// the trail, down the picture is along it, and it repeats every 20 units. It
// is added on top of the world, so black does not show. Pure functions; the
// trail studio draws with them.

/** Units of trail one whole texture covers (trail.ts: textureRes 0.05). */
export const TEXTURE_UNITS = 20;
/** Pixels across and down: a size the game's textures come in. */
export const TRAIL_SIZE = 256;

/** How often the pattern fits in the texture: more is a shorter pattern. */
export const PATTERNS = [1, 2, 4] as const;
export type PatternCount = (typeof PATTERNS)[number];

export interface Tile {
	/** Drawn upside down, so it meets its neighbour with the same edge. */
	flipped: boolean;
	height: number;
	y: number;
}

/**
 * Where each copy of the picture goes, top to bottom. `smooth` puts each one
 * next to a copy of itself upside down: any picture then runs on without a
 * seam, also where the texture starts again.
 */
export function trailTiles(
	copies: PatternCount,
	smooth: boolean,
	size = TRAIL_SIZE
): Tile[] {
	const count = smooth ? copies * 2 : copies;
	const height = size / count;
	return Array.from({ length: count }, (_, i) => ({
		flipped: smooth && i % 2 === 1,
		height,
		y: i * height,
	}));
}

/** Units of trail before the pattern starts again. */
export const patternUnits = (copies: PatternCount): number =>
	TEXTURE_UNITS / copies;

export type Rgb = readonly [red: number, green: number, blue: number];

/**
 * Colours the pixels in place. `strength` 0 leaves them, 1 keeps only how
 * bright each one is, in the colour.
 */
export function tintPixels(
	rgba: Uint8ClampedArray,
	[red, green, blue]: Rgb,
	strength: number
): void {
	const mix = Math.min(1, Math.max(0, strength));
	if (mix === 0) {
		return;
	}
	for (let i = 0; i < rgba.length; i += 4) {
		const r = rgba[i] ?? 0;
		const g = rgba[i + 1] ?? 0;
		const b = rgba[i + 2] ?? 0;
		const bright = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
		rgba[i] = r * (1 - mix) + bright * red * mix;
		rgba[i + 1] = g * (1 - mix) + bright * green * mix;
		rgba[i + 2] = b * (1 - mix) + bright * blue * mix;
	}
}

/**
 * Softens the two long sides in place: `soft` 0 to 1 is how much of the half
 * width fades out. Without it a square picture has hard edges in the air.
 */
export function softenSides(
	rgba: Uint8ClampedArray,
	width: number,
	soft: number
): void {
	const reach = (Math.min(1, Math.max(0, soft)) * width) / 2;
	if (reach === 0) {
		return;
	}
	for (let i = 0; i < rgba.length; i += 4) {
		const x = (i / 4) % width;
		const fromSide = Math.min(x, width - 1 - x) + 0.5;
		if (fromSide < reach) {
			rgba[i + 3] = (rgba[i + 3] ?? 0) * (fromSide / reach);
		}
	}
}
