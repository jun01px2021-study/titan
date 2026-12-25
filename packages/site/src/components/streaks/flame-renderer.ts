/**
 * Draws the streak flames. A flame is one continuous body of fire, worked out
 * per pixel by a small WebGL shader: noise that rises and tears the edge of a
 * teardrop into tongues, hot at the avatar and cooler to the tip, with a few
 * embers above it.
 *
 * One hidden WebGL canvas serves every flame on the page. Browsers allow only
 * a handful of WebGL contexts, and the tiers dialog alone shows 25 fires, so
 * each flame is a plain 2D canvas: per frame the shader draws every different
 * picture into the shared canvas, side by side, and then they are copied
 * across, so the graphics card is waited for once a frame and not once a
 * flame (flame-share.ts). It is 30 frames a second at most, and fewer when
 * many flames are in sight or drawing them takes long. Flames off screen or
 * in a hidden tab are skipped and the loop stops when none is left. Reduced
 * motion gets one still frame; a slow device draws them less often, or leaves
 * them as they are (tf-stage pace.ts).
 *
 * No WebGL (refused, lost, drawing nothing, or without a graphics card):
 * flame-cpu.ts paints the same fire on the same canvases, so it burns in every
 * browser. `fireMode` says
 * which of the two is at work, and each flame's box carries it as `data-fire`.
 */

import { createPace } from "@hype/tf-stage";

import { prefersReducedMotion, subscribeReducedMotion } from "@/lib/a11y";
import { type CpuFlame, drawFlameCpu } from "./flame-cpu";
import {
	BOX_HEIGHT,
	BOX_WIDTH,
	buildStage,
	FLAME_BOX,
	ORANGE,
	paintSheet,
	type Rgb,
	type Stage,
} from "./flame-gpu";
import {
	type FlamePicture,
	flameDue,
	flameGap,
	flameSeed,
	flameWanted,
	packSheets,
	sharePictures,
} from "./flame-share";

export { FLAME_BOX } from "./flame-gpu";

/** How a flame burns (streak-tiers.ts picks one for each streak height). */
export interface FlameLook {
	/** Height of the fire above the avatar's top, in avatar radii. */
	height: number;
	/** Strength of the whole flame, 0 to 1. */
	power: number;
	/** Embers rising above the flame, 0 to 6. */
	sparks: number;
	/** How fast the fire rises, in avatar radii a second. */
	speed: number;
}

const MAX_DPR = 2;
/** Without WebGL: how often a flame is repainted, and the work in one frame. */
const CPU_FRAME_MS = 40;
const CPU_BUDGET_MS = 7;
const CPU_FLAMES_A_FRAME = 14;

interface Flame {
	canvas: HTMLCanvasElement;
	/** Its tier's colour, read from the styles when it is first drawn. */
	color: Rgb | null;
	ctx: CanvasRenderingContext2D;
	/** When it was last drawn (the frame clock). */
	drawn: number;
	look: FlameLook;
	seed: number;
	/** Drawn at least once at its current size, colour and look. */
	settled: boolean;
	visible: boolean;
}

const flames = new Set<Flame>();
const pace = createPace();
let stage: Stage | null = null;
/** WebGL cannot draw the flames, for now (context lost) or at all. */
let refused = false;
let frame = 0;
let lastFrame = 0;
let lastTick = 0;
/** What the last two drawings took, in milliseconds. */
let costs: [number, number] = [0, 0];
let seeds = 0;
let light = false;
let still = false;
let watching = false;

/** What draws the fire: the graphics card, or the processor without WebGL. */
export type FireMode = "cpu" | "gpu";

export const fireMode = (): FireMode => (refused ? "cpu" : "gpu");

function setRefused(next: boolean) {
	refused = next;
	for (const flame of flames) {
		flame.settled = false;
		markMode(flame.canvas);
	}
	schedule();
}

function markMode(canvas: HTMLCanvasElement) {
	const box = canvas.parentElement;
	if (box && box.dataset.fire !== fireMode()) {
		box.dataset.fire = fireMode();
	}
}

function getStage(): Stage | null {
	if (stage || refused) {
		return stage;
	}
	const canvas = document.createElement("canvas");
	canvas.addEventListener("webglcontextlost", (event) => {
		// Keep the canvas, so the browser can hand the context back. The
		// processor draws until it does.
		event.preventDefault();
		stage = null;
		setRefused(true);
	});
	canvas.addEventListener("webglcontextrestored", () => {
		stage = buildStage(canvas);
		setRefused(!stage);
	});
	stage = buildStage(canvas);
	if (!stage) {
		setRefused(true);
	}
	return stage;
}

const CSS_NUMBER = /-?[\d.]+(?:e-?\d+)?/g;

/**
 * A computed CSS colour, `rgb(68, 142, 239)` or `color(srgb 0.27 0.56 0.94)`,
 * as 0 to 1. Titan's orange when it is neither.
 */
export function parseColor(value: string): Rgb {
	const scale = value.startsWith("rgb") ? 255 : 1;
	if (!(value.startsWith("rgb") || value.startsWith("color(srgb "))) {
		return [...ORANGE];
	}
	const [r = 1, g = 0.31, b = 0] = (value.match(CSS_NUMBER) ?? []).map((part) =>
		Math.min(1, Math.max(0, Number(part) / scale))
	);
	return [r, g, b];
}

/**
 * The tier colour of a flame. streak-fire.css gives the canvas its
 * `--streak-color` as an sRGB `color`. Read from the styles and not from a
 * painted pixel: browsers that guard against fingerprinting scramble those.
 */
const readColor = (el: Element) => parseColor(getComputedStyle(el).color);

/** Every tier's colour on this page, by its `data-streak-tier`. */
const tierColors = new Map<string, Rgb>();

/**
 * Give the flames their colour, all of them before anything is written: each
 * style read after a write works out the styles of the page once more, and a
 * list of players did that for every avatar in it. A tier is read once.
 */
function colorFlames(due: readonly Flame[]) {
	for (const flame of due) {
		if (flame.color) {
			continue;
		}
		const tier = flame.canvas.parentElement?.dataset.streakTier;
		const known = tier ? tierColors.get(tier) : undefined;
		flame.color = known ?? readColor(flame.canvas);
		if (tier && !known) {
			tierColors.set(tier, flame.color);
		}
	}
}

/** A still flame is the same picture every time it is drawn. */
const clock = (now: number) => (still ? 4 : now / 1000);

function drawCpu(flame: Flame, now: number) {
	const avatar = flame.canvas.width / BOX_WIDTH;
	const cpu: CpuFlame = {
		color: flame.color ?? ORANGE,
		light,
		look: flame.look,
		seed: flame.seed,
		time: clock(now),
	};
	drawFlameCpu(
		flame.ctx,
		{
			radius: avatar / 2,
			x: flame.canvas.width / 2,
			y: (FLAME_BOX.above + 0.5) * avatar,
		},
		cpu
	);
}

/** What the shader drew last, on a plain canvas (`readSheet`). */
let sheetCopy: CanvasRenderingContext2D | null = null;

/**
 * The sheet the shader just drew, for `copies` flames to take their picture
 * from. Taking a picture off a WebGL canvas waits for the shader, each time
 * anew on a device without a graphics card (#1459): with more than one flame
 * the whole sheet is taken once, and the flames copy that.
 */
function readSheet(
	source: HTMLCanvasElement,
	copies: number
): HTMLCanvasElement {
	if (copies > 1) {
		sheetCopy ??= document.createElement("canvas").getContext("2d");
	}
	if (!sheetCopy || copies <= 1) {
		return source;
	}
	const { canvas } = sheetCopy;
	if (canvas.width !== source.width || canvas.height !== source.height) {
		canvas.width = source.width;
		canvas.height = source.height;
	}
	sheetCopy.clearRect(0, 0, canvas.width, canvas.height);
	sheetCopy.drawImage(source, 0, 0);
	return canvas;
}

/** Put the picture at `x`, `y` of `source` on a flame's own canvas. */
function show(
	{ canvas, ctx }: Flame,
	source: HTMLCanvasElement,
	x: number,
	y: number
) {
	const { height, width } = canvas;
	ctx.clearRect(0, 0, width, height);
	ctx.drawImage(source, x, y, width, height, 0, 0, width, height);
}

function settle(picture: FlamePicture<Flame>, now: number) {
	for (const flame of picture.all) {
		flame.drawn = now;
		flame.settled = true;
	}
}

/** One picture on the processor, copied to every flame that shows it. */
function paintCpu(picture: FlamePicture<Flame>, now: number) {
	drawCpu(picture.first, now);
	for (const flame of picture.all) {
		if (flame !== picture.first) {
			show(flame, picture.first.canvas, 0, 0);
		}
	}
	settle(picture, now);
}

/** Draw `due` now: every different picture once, then a copy for each flame. */
function draw(due: readonly Flame[], now: number) {
	colorFlames(due);
	const pictures = sharePictures(due);
	if (pictures.length === 0) {
		return;
	}
	const target = getStage();
	if (target && drawGpu(target, pictures, now)) {
		return;
	}
	for (const picture of pictures) {
		paintCpu(picture, now);
	}
}

/** Returns false when WebGL turns out not to draw here. */
function drawGpu(
	target: Stage,
	pictures: readonly FlamePicture<Flame>[],
	now: number
): boolean {
	for (const sheet of packSheets(pictures)) {
		if (!paintSheet(target, sheet, { light, seconds: clock(now) })) {
			stage = null;
			setRefused(true);
			return false;
		}
		const copies = sheet.cells.reduce(
			(sum, { item }) => sum + item.all.length,
			0
		);
		const source = readSheet(target.canvas, copies);
		for (const { item, x, y } of sheet.cells) {
			for (const flame of item.all) {
				show(flame, source, x, y);
			}
			settle(item, now);
		}
	}
	return true;
}

/**
 * Repaint on the processor: the flames that waited longest first, each a few
 * times a second, and never so many in one frame that the page stutters.
 */
function tickCpu(wanted: Flame[], now: number) {
	const due = wanted
		.filter((flame) => still || now - flame.drawn >= CPU_FRAME_MS)
		.sort((a, b) => a.drawn - b.drawn);
	colorFlames(due);
	const start = performance.now();
	for (const picture of sharePictures(due).slice(0, CPU_FLAMES_A_FRAME)) {
		paintCpu(picture, now);
		if (performance.now() - start > CPU_BUDGET_MS) {
			return;
		}
	}
}

/** The flames that have to be drawn: in sight, and moving or not drawn yet. */
const wantedFlames = () => {
	const page = { hidden: document.hidden, still };
	return [...flames].filter(
		(flame) => flame.canvas.width > 0 && flameWanted(flame, page)
	);
};

function tick(now: number) {
	frame = 0;
	const wanted = wantedFlames();
	const unsettled = wanted.some((flame) => !flame.settled);
	const due = pace.step((now - lastTick) / 1000, unsettled) !== null;
	lastTick = now;
	// The cheaper of the last two: one hiccup is not a slow device.
	const gap = flameGap(wanted.length, Math.min(...costs));
	if (due && flameDue(now, lastFrame, gap)) {
		lastFrame = now;
		const start = performance.now();
		if (refused) {
			tickCpu(wanted, now);
		} else {
			// While they hold still, a flame that comes into sight is drawn alone.
			draw(pace.holds() ? wanted.filter((f) => !f.settled) : wanted, now);
		}
		costs = [costs[1], performance.now() - start];
	}
	schedule();
}

function schedule() {
	if (frame === 0 && wantedFlames().length > 0) {
		frame = requestAnimationFrame(tick);
	}
}

function repaint() {
	tierColors.clear();
	for (const flame of flames) {
		flame.color = null;
		flame.settled = false;
	}
	schedule();
}

// The two listeners stay for the life of the tab, so they are functions of the
// module: written inside watch(), which the build folds into mountFlame(), they
// held the first flame's canvas, and with it the whole page it was on (#1819).
function onTheme() {
	light = !document.documentElement.classList.contains("dark");
	repaint();
}

function onMotion() {
	still = prefersReducedMotion();
	repaint();
}

/** Follow the page theme and the reduced motion setting, once. */
function watch() {
	if (watching) {
		return;
	}
	watching = true;
	onTheme();
	new MutationObserver(onTheme).observe(document.documentElement, {
		attributeFilter: ["class"],
		attributes: true,
	});
	onMotion();
	subscribeReducedMotion(onMotion);
	document.addEventListener("visibilitychange", schedule);
}

/** The flame on each lit canvas, for the two observers below. */
const lit = new WeakMap<Element, Flame>();

/** Sizes change together (a list that opens), so they are drawn together. */
function onSize(entries: ResizeObserverEntry[]) {
	const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
	const emptied: Flame[] = [];
	for (const { contentRect, target } of entries) {
		const flame = lit.get(target);
		if (!flame) {
			continue;
		}
		const { canvas } = flame;
		const width = Math.round(contentRect.width * dpr);
		// Keep the shader's box exact, whatever the rounding of the layout.
		const height = Math.round((width * BOX_HEIGHT) / BOX_WIDTH);
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
			flame.settled = false;
			if (flame.visible) {
				emptied.push(flame);
			}
		}
	}
	// Resizing empties the canvas: fill it before the next paint.
	draw(emptied, performance.now());
	schedule();
}

function onSight(entries: IntersectionObserverEntry[]) {
	for (const { isIntersecting, target } of entries) {
		const flame = lit.get(target);
		if (flame) {
			flame.visible = isIntersecting;
		}
	}
	schedule();
}

let sizes: ResizeObserver | null = null;
let sights: IntersectionObserver | null = null;

/**
 * Light a flame on `canvas`, which fills the `.streak-fire` box of its avatar.
 * Returns the function that puts it out.
 */
export function mountFlame(
	canvas: HTMLCanvasElement,
	look: FlameLook
): () => void {
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		throw new Error("Streak fire: this browser gave no 2D canvas");
	}
	watch();
	seeds += 1;
	const flame: Flame = {
		canvas,
		color: null,
		ctx,
		drawn: 0,
		look,
		seed: flameSeed(seeds),
		settled: false,
		visible: false,
	};
	flames.add(flame);
	lit.set(canvas, flame);
	markMode(canvas);
	sizes ??= new ResizeObserver(onSize);
	sights ??= new IntersectionObserver(onSight, { rootMargin: "64px" });
	sizes.observe(canvas);
	sights.observe(canvas);
	return () => {
		sizes?.unobserve(canvas);
		sights?.unobserve(canvas);
		lit.delete(canvas);
		flames.delete(flame);
	};
}
