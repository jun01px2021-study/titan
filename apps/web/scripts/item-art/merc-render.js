// The TF2 Wiki's class renders for the item pictures that show a mercenary
// (boss-egg-scene.js, mercs-scene.js). The wiki has them in RED only, so
// blu() repaints the RED team cloth in BLU, leaving skin, leather and guns.
// Credited in public/art/tf2/CREDITS.md.
import { canvas2d, remoteImage, trimmed, wikiFile } from "./item-art-stage.js";

const clamp = (v) => Math.min(1, Math.max(0, v));

/** How much of a pixel is RED team cloth, 0 to 1. */
function cloth(r, g, b) {
	const max = Math.max(r, g, b);
	const c = max - Math.min(r, g, b);
	if (c === 0 || max !== r) {
		return 0;
	}
	const hue = Math.abs((60 * (g - b)) / c);
	return clamp((c / max - 0.56) / 0.08) * clamp((14 - hue) / 4);
}

/** The render with its RED cloth in BLU. */
export function blu(render) {
	const [out, ctx] = canvas2d(render.width, render.height);
	ctx.drawImage(render, 0, 0);
	const image = ctx.getImageData(0, 0, out.width, out.height);
	const px = image.data;
	for (let i = 0; i < px.length; i += 4) {
		const m = cloth(px[i], px[i + 1], px[i + 2]);
		const v = px[i];
		px[i] += (v * 0.42 - px[i]) * m;
		px[i + 1] += (v * 0.66 - px[i + 1]) * m;
		px[i + 2] += (v * 0.8 - px[i + 2]) * m;
	}
	ctx.putImageData(image, 0, 0);
	return out;
}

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
