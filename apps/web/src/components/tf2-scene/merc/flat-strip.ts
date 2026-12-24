/**
 * The flat trail, for a browser that cannot draw the 3D scene: the same
 * sprite, tinted the same way, laid as one strip across a 2D canvas with
 * the oldest end on the left and the head on the right. Width and alpha
 * follow the trail's age as in game (trail.ts). The sprite is read the
 * way the game reads it with v at 0: the mean of its top and bottom rows.
 * An item trail (ITEM_TRAIL) repeats the whole sprite along the strip and
 * adds it on top, as render mode 5 does.
 */

import { alphaAt, ITEM_TRAIL, widthAt } from "./trail";

export interface Pixels {
	data: Uint8ClampedArray;
	height: number;
	width: number;
}

/** The share of the frame's height the head's width (15 units) takes. */
const HEAD_SHARE = 0.16;
/** The strip's ends, as shares of the frame's width. */
const TAIL_AT = 0.08;
const HEAD_AT = 0.9;
/** How far the strip bends up and down, as a share of the height. */
const BEND = 0.07;

/** The sprite across its width (u), 0 to 1 per channel, three a texel. */
export function edgeProfile(sprite: Pixels): Float32Array {
	const { data, height, width } = sprite;
	const profile = new Float32Array(width * 3);
	const bottom = (height - 1) * width * 4;
	for (let u = 0; u < width; u += 1) {
		for (let channel = 0; channel < 3; channel += 1) {
			const top = data[u * 4 + channel] ?? 0;
			const low = data[bottom + u * 4 + channel] ?? 0;
			profile[u * 3 + channel] = (top + low) / 2 / 255;
		}
	}
	return profile;
}

/** The profile at `u` (0 to 1), filtered between texel centres and
 * wrapping, as the sprite has no clamp flag. */
export function sampleProfile(
	profile: Float32Array,
	u: number
): [number, number, number] {
	const count = profile.length / 3;
	const at = u * count - 0.5;
	const low = Math.floor(at);
	const part = at - low;
	const a = (((low % count) + count) % count) * 3;
	const b = ((((low + 1) % count) + count) % count) * 3;
	const mix = (channel: number) =>
		(profile[a + channel] as number) * (1 - part) +
		(profile[b + channel] as number) * part;
	return [mix(0), mix(1), mix(2)];
}

/** The strip's middle line at `share` (0 to 1) across the frame. */
export function stripMiddle(share: number, height: number): number {
	return height * (0.55 + BEND * Math.sin(share * Math.PI * 2));
}

/**
 * Calls `put` for every pixel the strip covers: its index in `target`, u
 * across the strip, its distance from the tail in units and its life.
 */
function eachStripPixel(
	target: Pixels,
	put: (index: number, u: number, units: number, life: number) => void
): void {
	const { data, height, width } = target;
	data.fill(0);
	const tail = Math.round(width * TAIL_AT);
	const head = Math.round(width * HEAD_AT);
	const scale = (height * HEAD_SHARE) / widthAt(1);
	for (let x = tail; x <= head; x += 1) {
		const life = (x - tail) / Math.max(1, head - tail);
		const across = widthAt(life) * scale;
		const middle = stripMiddle(x / width, height);
		const top = middle - across / 2;
		const first = Math.max(0, Math.floor(top));
		const last = Math.min(height - 1, Math.ceil(top + across));
		for (let y = first; y <= last; y += 1) {
			const u = (y + 0.5 - top) / across;
			if (u >= 0 && u <= 1) {
				put((y * width + x) * 4, u, (x - tail) / scale, life);
			}
		}
	}
}

/** Paints the strip into `target` (cleared first), tinted `rgb` (0 to
 * 255 channels). */
export function paintStrip(
	target: Pixels,
	profile: Float32Array,
	rgb: readonly [number, number, number]
): void {
	const { data } = target;
	eachStripPixel(target, (i, u, _units, life) => {
		const [r, g, b] = sampleProfile(profile, u);
		data[i] = r * rgb[0];
		data[i + 1] = g * rgb[1];
		data[i + 2] = b * rgb[2];
		data[i + 3] = Math.round(alphaAt(life) * 255);
	});
}

/** The sprite's texel at (u, v), both wrapping, 0 to 1 per channel. */
export function texelAt(
	sprite: Pixels,
	u: number,
	v: number
): [number, number, number, number] {
	const wrap = (value: number, size: number) =>
		((Math.floor(value * size) % size) + size) % size;
	const i = (wrap(v, sprite.height) * sprite.width + wrap(u, sprite.width)) * 4;
	const at = (channel: number) => (sprite.data[i + channel] ?? 0) / 255;
	return [at(0), at(1), at(2), at(3)];
}

/**
 * Paints an item trail into `target` (cleared first): the sprite repeating
 * along the strip every 1 / textureRes units, added on top. A canvas pixel
 * cannot add, so each one carries the added light as its colour over its
 * strongest channel: over the dark panel that is the same light. `rgb` is the
 * trail's paint (0 to 255 channels), white without one.
 */
export function paintItemStrip(
	target: Pixels,
	sprite: Pixels,
	rgb: readonly [number, number, number] = [255, 255, 255]
): void {
	const { data } = target;
	eachStripPixel(target, (i, u, units, life) => {
		const [r, g, b, a] = texelAt(sprite, u, units * ITEM_TRAIL.textureRes);
		const strength = a * alphaAt(life);
		const light = [
			(r * strength * rgb[0]) / 255,
			(g * strength * rgb[1]) / 255,
			(b * strength * rgb[2]) / 255,
		] as const;
		const most = Math.max(...light);
		if (most <= 0) {
			return;
		}
		data[i] = (light[0] / most) * 255;
		data[i + 1] = (light[1] / most) * 255;
		data[i + 2] = (light[2] / most) * 255;
		data[i + 3] = most * 255;
	});
}
