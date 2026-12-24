// The browser half of render-wardrobe-art.ts: one Wardrobe item on one
// see-through canvas, drawn at the moments the script asks for: TF2's own
// animations on the dressed Soldier, or an unusual effect over his hat, both
// on the stage the site shows them on (packages/tf-stage).
import {
	catalogItem,
	createMercStage,
	DEFAULT_ASSET_BASE,
	fetchCatalog,
	toItems,
	UNUSUAL_EFFECT_IDS,
} from "@hype/tf-stage";

import {
	wardrobeAct,
	wardrobeEffect,
} from "@/components/wardrobe/wardrobe-acts";

import type { ArtPage, Cut } from "./art-page";

/** The Team Captain, Summer Shades and The All-Father. */
const WORN = [378, 486, 647];
/** Nearer to the front than the loadout's view, so both arms show. */
const YAW = -0.25;
/** Fainter than this does not count as part of the figure (of 255). */
const FAINT = 6;
const page = window as unknown as ArtPage;
const canvas = document.querySelector("canvas") as HTMLCanvasElement;
const id = new URLSearchParams(window.location.search).get("item") ?? "";

// The clock is the script's: a frame is drawn when it asks for one, at the
// time it asks for, however slow this machine draws.
let now = 0;
let ids = 0;
const waiting = new Map<number, FrameRequestCallback>();
performance.now = () => now;
window.requestAnimationFrame = (callback) => {
	ids += 1;
	waiting.set(ids, callback);
	return ids;
};
window.cancelAnimationFrame = (handle) => {
	waiting.delete(handle);
};
function tick(ms: number) {
	now += ms;
	const due = [...waiting.values()];
	waiting.clear();
	for (const callback of due) {
		callback(now);
	}
}

/**
 * A pixel of the merc stage: sRGB, multiplied by its cover. Divided by it
 * again, an edge keeps the figure's own colour and no dark rim.
 */
function flatPixel(from: Uint8Array, at: number, to: Uint8ClampedArray) {
	const cover = from[at + 3] ?? 0;
	for (let c = 0; c < 3; c += 1) {
		to[c] = cover > 0 ? ((from[at + c] ?? 0) * 255) / cover : 0;
	}
	to[3] = cover;
}

/** Reads the canvas back, cut to what is drawn on it. */
function read(): Cut | null {
	const gl = canvas.getContext("webgl2") as WebGL2RenderingContext;
	const { height, width } = canvas;
	const raw = new Uint8Array(width * height * 4);
	gl.bindFramebuffer(gl.FRAMEBUFFER, null);
	gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
	const full = new Uint8ClampedArray(raw.length);
	let [left, right, top, bottom] = [width, -1, height, -1];
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			// WebGL counts rows from the bottom.
			const to = (y * width + x) * 4;
			const out = full.subarray(to, to + 4);
			flatPixel(raw, ((height - 1 - y) * width + x) * 4, out);
			if ((out[3] ?? 0) > FAINT) {
				left = Math.min(left, x);
				right = Math.max(right, x);
				top = Math.min(top, y);
				bottom = Math.max(bottom, y);
			}
		}
	}
	if (right < 0) {
		return null;
	}
	const wide = right - left + 1;
	const tall = bottom - top + 1;
	let text = "";
	for (let y = top; y <= bottom; y += 1) {
		const from = (y * width + left) * 4;
		text += String.fromCharCode(
			...full.subarray(from, from + wide * 4).values()
		);
	}
	return {
		data: btoa(text),
		edge:
			left === 0 || top === 0 || right === width - 1 || bottom === height - 1,
		height: tall,
		width: wide,
		x: left,
		y: top,
	};
}

/** What the item puts on a figure: an animation, or an effect over his hat. */
function shown() {
	const act = wardrobeAct(id, "soldier");
	if (act) {
		return { act };
	}
	const unusual = UNUSUAL_EFFECT_IDS.find(
		(effect) => effect === wardrobeEffect(id)
	);
	if (!unusual) {
		throw new Error(`${id} has no animation and no effect`);
	}
	return { pose: "proud", unusual, view: "head" } as const;
}

/** The dressed Soldier with the item. */
async function stand() {
	const catalog = await fetchCatalog(DEFAULT_ASSET_BASE, "soldier");
	const items = WORN.flatMap((defindex) => {
		const entry = catalogItem(catalog, defindex);
		if (!entry) {
			throw new Error(`no item ${defindex} in the Soldier's catalogue`);
		}
		return toItems(entry);
	});
	let why: unknown;
	const stage = await createMercStage(canvas, {
		cutout: true,
		interactive: false,
		onState: (_, error) => {
			why = error ?? why;
		},
		reducedMotion: false,
	});
	const merc = { ...shown(), cls: "soldier", items, yaw: YAW } as const;
	if (!(await stage.setMerc(merc))) {
		throw new Error(`the Soldier did not come in: ${String(why)}`);
	}
	page.draw = (ms) => {
		tick(ms);
		// In the same task as the frame: the canvas is cleared after it.
		return read();
	};
	page.ready = true;
}

stand().catch((e: unknown) => {
	page.failed = String((e as Error).stack ?? e);
});
