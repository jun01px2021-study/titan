// The browser half of render-wardrobe-art.ts: one Wardrobe item on one
// see-through canvas, drawn at the moments the script asks for. Stances, the
// taunt and the animated avatar are TF2's own animations on the dressed
// Soldier (packages/tf-stage); an unusual is the game's particle effect on his
// head (components/worn-look).
import {
	catalogItem,
	createMercStage,
	DEFAULT_ASSET_BASE,
	fetchCatalog,
	toItems,
} from "@hype/tf-stage";

import {
	WARDROBE_EFFECTS,
	wardrobeAct,
} from "@/components/wardrobe/wardrobe-acts";
import { createViewer } from "@/components/worn-look/engine";
import { sampleLook } from "@/components/worn-look/sample-looks";

import type { ArtPage, Cut } from "./art-page";

/** The Team Captain, Summer Shades and The All-Father. */
const WORN = [378, 486, 647];
/** Nearer to the front than the loadout's view, so both arms show. */
const YAW = -0.25;
/** The head's own view is one part in three of the canvas: flames and clouds
 * rise far above it, and the picture is cut to what is drawn. */
const HEAD_ZOOM = 1 / 3;
/** Fainter than this does not count as part of the figure (of 255). */
const FAINT = 6;
/** An effect's haze: this much cover (of 255) goes, and the rest rises to
 * full. Thin smoke is lost on a dark card and a grey smudge on a light one. */
const HAZE = 36;
/** Thin soot is unseen on a dark card and a grey ring on a light one: the
 * darker a pixel, the more of its cover goes, up to this much on top. */
const SOOT = 80;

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

/** sRGB (0 to 255) to linear light (0 to 1), and back. */
const LINEAR = Float32Array.from({ length: 256 }, (_, value) => {
	const v = value / 255;
	return v <= 0.040_45 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
const encode = (v: number) =>
	v <= 0.003_130_8 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;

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

/**
 * A pixel of the effect viewer: multiplied by its cover in linear light, then
 * put in sRGB. A glow adds light and covers little, which a picture file
 * cannot say, so the light past the cover becomes cover of its own: the same
 * on a dark card, and still a flame on a light one.
 */
function glowPixel(from: Uint8Array, at: number, to: Uint8ClampedArray) {
	const cover = (from[at + 3] ?? 0) / 255;
	const light = [0, 1, 2].map((c) => LINEAR[from[at + c] ?? 0] ?? 0);
	const most = Math.max(cover, ...light);
	for (let c = 0; c < 3; c += 1) {
		to[c] = most > 0 ? encode((light[c] ?? 0) / most) * 255 : 0;
	}
	const seen = (cover + (1 - cover) * encode(most - cover)) * 255;
	const lit = Math.max(to[0] ?? 0, to[1] ?? 0, to[2] ?? 0) / 255;
	const haze = HAZE + SOOT * (1 - lit);
	to[3] = (Math.max(0, seen - haze) * 255) / (255 - haze);
}

/** Reads the canvas back, cut to what is drawn on it. */
function read(pixel: typeof flatPixel): Cut | null {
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
			pixel(raw, ((height - 1 - y) * width + x) * 4, out);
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

/** The dressed Soldier in the item's animation. */
async function standMerc(act: NonNullable<ReturnType<typeof wardrobeAct>>) {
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
	if (!(await stage.setMerc({ act, cls: "soldier", items, yaw: YAW }))) {
		throw new Error(`the Soldier did not come in: ${String(why)}`);
	}
	return flatPixel;
}

/** His head with the effect over it. */
async function standHead(effect: number) {
	const look = sampleLook("soldier", "red", true, effect);
	await createViewer({
		...look,
		animate: true,
		canvas,
		turn: "none",
		view: "head",
		zoom: HEAD_ZOOM,
	});
	return glowPixel;
}

async function stand() {
	const act = wardrobeAct(id, "soldier");
	const effect = WARDROBE_EFFECTS[id];
	if (!act && effect === undefined) {
		throw new Error(`${id} has no animation and no effect`);
	}
	const pixel = await (act ? standMerc(act) : standHead(effect ?? 0));
	page.draw = (ms) => {
		if (!act) {
			// An effect moves on by a twentieth of a second at most.
			tick(ms / 2);
		}
		tick(act ? ms : ms / 2);
		// In the same task as the frame: the canvas is cleared after it.
		return read(pixel);
	};
	page.ready = true;
}

stand().catch((e: unknown) => {
	page.failed = String((e as Error).stack ?? e);
});
