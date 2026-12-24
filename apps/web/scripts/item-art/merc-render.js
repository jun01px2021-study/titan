// The TF2 Wiki's class renders for the item pictures that show a mercenary
// (mercs-scene.js), and the other wiki renders. Credited in
// public/art/tf2/CREDITS.md.
import { Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import {
	canvas2d,
	colorTexture,
	remoteImage,
	trimmed,
	wikiFile,
} from "./item-art-stage.js";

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

/** The Horsemann without the purple light his render has on it. */
export const daylight = (render) =>
	repainted(render, (px, i) => {
		const [r, g, b] = px.subarray(i, i + 3);
		const grey = (r * 0.35 + g * 0.4 + b * 0.25) * 1.35 + 10;
		const m = clamp((b - Math.min(r, g)) / 24) * (b >= r ? 0.8 : 0.4);
		mix(px, i, [grey, grey * 0.94, grey * 0.96], m);
	});

/** The Heavy with green skin: only skin tones change, not cloth or brass. */
export const greenSkin = (render) =>
	repainted(render, (px, i) => {
		const [r, g, b] = px.subarray(i, i + 3);
		const skin = clamp((g - b) / 10) * clamp((b / (r + 1) - 0.36) / 0.08);
		const grey = r * 0.62 + g * 0.38;
		const amount = skin * clamp((r - b - 18) / 16);
		mix(px, i, [grey * 0.5, grey * 0.92, grey * 0.36], amount);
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

/**
 * `render` as a flat figure `high` units tall standing in a 3D scene, its
 * feet at (x, y): props can pass in front of it and behind it.
 */
export function standing(render, high, x = 0, y = 0, z = 0) {
	const wide = (high * render.width) / render.height;
	const figure = new Mesh(
		new PlaneGeometry(wide, high),
		new MeshBasicMaterial({
			map: colorTexture(render),
			toneMapped: false,
			transparent: true,
		})
	);
	figure.position.set(x, y + high / 2, z);
	return figure;
}
