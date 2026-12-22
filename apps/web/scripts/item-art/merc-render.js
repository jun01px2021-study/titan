// The TF2 Wiki's class renders for the item pictures that show a mercenary
// (boss-egg-scene.js, mercs-scene.js). The wiki has them in RED only, so
// blu() repaints the RED team cloth in BLU, leaving skin, leather and guns.
// Credited in public/art/tf2/CREDITS.md.
import { canvas2d, remoteImage, trimmed, wikiFile } from "./item-art-stage.js";

const clamp = (v) => Math.min(1, Math.max(0, v));

/** `render` with every pixel changed in place by `paint(px, i)`. */
function repainted(render, paint) {
	const [out, ctx] = canvas2d(render.width, render.height);
	ctx.drawImage(render, 0, 0);
	const image = ctx.getImageData(0, 0, out.width, out.height);
	for (let i = 0; i < image.data.length; i += 4) {
		paint(image.data, i);
	}
	ctx.putImageData(image, 0, 0);
	return out;
}

/** Moves pixel i of `px` towards `to` by `amount` (0 to 1). */
function mix(px, i, to, amount) {
	for (let k = 0; k < 3; k += 1) {
		px[i + k] += (to[k] - px[i + k]) * amount;
	}
}

/** How much of a pixel is red cloth at least `least` saturated, 0 to 1. */
function cloth([r, g, b], least, hueEnd) {
	const max = Math.max(r, g, b);
	const c = max - Math.min(r, g, b);
	if (c === 0 || max !== r) {
		return 0;
	}
	const hue = Math.abs((60 * (g - b)) / c);
	return clamp((c / max - least) / 0.08) * clamp((hueEnd - hue) / 4);
}

/** The render with its RED cloth in BLU. */
export const blu = (render) =>
	repainted(render, (px, i) => {
		const v = px[i];
		const m = cloth(px.subarray(i, i + 3), 0.56, 14);
		mix(px, i, [v * 0.42, v * 0.66, v * 0.8], m);
	});

/** The Spy in BLU: his suit is a pale red all over, his mask a deep one. */
export const bluSuit = (render) =>
	repainted(render, (px, i) => {
		const v = px[i];
		const m = cloth(px.subarray(i, i + 3), 0.2, 17);
		mix(px, i, [v * 0.55, v * 0.75, v * 0.92], m);
	});

/** The Horsemann without the purple light his render has on it. */
export const daylight = (render) =>
	repainted(render, (px, i) => {
		const [r, g, b] = px.subarray(i, i + 3);
		const grey = (r * 0.35 + g * 0.4 + b * 0.25) * 1.35 + 10;
		const m = clamp((b - Math.min(r, g)) / 24) * (b >= r ? 0.8 : 0.4);
		mix(px, i, [grey, grey * 0.94, grey * 0.96], m);
	});

/** A TF2 Wiki render cut to its visible pixels. */
export async function wikiRender(file) {
	return trimmed(await remoteImage(wikiFile(file)));
}

/**
 * Draws `render` inside the box (x, y, w, h), all shares of the frame, as
 * large as fits, standing on the bottom and centred (or against `side`:
 * 0 left, 1 right). `shadow` is a soft contact shadow behind it.
 */
export function place(ctx, size, render, box, { shadow = false, side = 0.5 }) {
	const scale = Math.min(
		(box.w * size) / render.width,
		(box.h * size) / render.height
	);
	const w = render.width * scale;
	const h = render.height * scale;
	ctx.save();
	if (shadow) {
		ctx.shadowColor = "rgba(0, 0, 0, 0.4)";
		ctx.shadowBlur = size * 0.02;
		ctx.shadowOffsetY = size * 0.008;
	}
	ctx.drawImage(
		render,
		box.x * size + (box.w * size - w) * side,
		(box.y + box.h) * size - h,
		w,
		h
	);
	ctx.restore();
}
