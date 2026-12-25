/**
 * Draws the streak flames. A flame is one continuous body of fire, worked out
 * per pixel by a small WebGL shader: noise that rises and tears the edge of a
 * teardrop into tongues, hot at the avatar and cooler to the tip, with a few
 * embers above it.
 *
 * One hidden WebGL canvas serves every flame on the page. Browsers allow only
 * a handful of WebGL contexts, and the tiers dialog alone shows 25 fires, so
 * each flame is a plain 2D canvas: per frame the shader draws it into the
 * shared canvas and the result is copied across. Flames off screen are
 * skipped and the loop stops when none is left. Reduced motion gets one still
 * frame; a slow device draws them less often, or leaves them as they are
 * (tf-stage pace.ts).
 *
 * No WebGL (refused, lost, or drawing nothing): flame-cpu.ts paints the same
 * fire on the same canvases, so it burns in every browser. `fireMode` says
 * which of the two is at work, and each flame's box carries it as `data-fire`.
 */

import { createPace } from "@hype/tf-stage";

import { prefersReducedMotion, subscribeReducedMotion } from "@/lib/a11y";
import { type CpuFlame, drawFlameCpu } from "./flame-cpu";
import { FRAGMENT, UNIFORMS, VERTEX } from "./flame-shader";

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

/**
 * The canvas box around the avatar, in avatar widths: 0.45 to each side, 1.1
 * above its top, and down to 0.8 of its height. streak-fire.css sets the same
 * box (`.streak-fire`).
 */
export const FLAME_BOX = { above: 1.1, below: 0.8, side: 0.45 } as const;

const BOX_WIDTH = 1 + FLAME_BOX.side * 2;
const BOX_HEIGHT = FLAME_BOX.above + FLAME_BOX.below;
const MAX_DPR = 2;
/** Draw at most this often, so 120 Hz and 144 Hz screens do not double the work. */
const MIN_FRAME_MS = 15;
/** Without WebGL: how often a flame is repainted, and the work in one frame. */
const CPU_FRAME_MS = 40;
const CPU_BUDGET_MS = 7;
const CPU_FLAMES_A_FRAME = 14;

type Uniforms = Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;

interface Flame {
	canvas: HTMLCanvasElement;
	color: [number, number, number];
	ctx: CanvasRenderingContext2D;
	/** When it was last drawn (the frame clock). */
	drawn: number;
	look: FlameLook;
	seed: number;
	/** Drawn at least once at its current size, colour and look. */
	settled: boolean;
	visible: boolean;
}

interface Stage {
	canvas: HTMLCanvasElement;
	gl: WebGLRenderingContext;
	/** It has been seen to draw fire. */
	proven: boolean;
	uniforms: Uniforms;
}

const flames = new Set<Flame>();
const pace = createPace();
let stage: Stage | null = null;
/** WebGL cannot draw the flames, for now (context lost) or at all. */
let refused = false;
let frame = 0;
let lastFrame = 0;
let lastTick = 0;
let seeds = 0;
let light = false;
let still = false;
let watching = false;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
	const shader = gl.createShader(type);
	if (!shader) {
		return null;
	}
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

function build(canvas: HTMLCanvasElement): Stage | null {
	const gl = canvas.getContext("webgl", {
		alpha: true,
		antialias: false,
		depth: false,
		powerPreference: "low-power",
		premultipliedAlpha: true,
		stencil: false,
	});
	// The rising noise needs highp: at mediump it breaks into blocks after a
	// few seconds on the clock.
	const precise = gl?.getShaderPrecisionFormat(
		gl.FRAGMENT_SHADER,
		gl.HIGH_FLOAT
	);
	if (!(gl && precise && precise.precision > 0)) {
		return null;
	}
	const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
	const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
	const program = gl.createProgram();
	if (!(vertex && fragment && program)) {
		return null;
	}
	gl.attachShader(program, vertex);
	gl.attachShader(program, fragment);
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		return null;
	}
	// biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram, not a React hook
	gl.useProgram(program);
	// One triangle that covers the whole viewport.
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([-1, -1, 3, -1, -1, 3]),
		gl.STATIC_DRAW
	);
	const at = gl.getAttribLocation(program, "a");
	gl.enableVertexAttribArray(at);
	gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
	gl.disable(gl.BLEND);
	gl.enable(gl.SCISSOR_TEST);
	gl.clearColor(0, 0, 0, 0);
	const uniforms = {} as Uniforms;
	for (const name of UNIFORMS) {
		uniforms[name] = gl.getUniformLocation(program, name);
	}
	return { canvas, gl, proven: false, uniforms };
}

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
	canvas.parentElement?.setAttribute("data-fire", fireMode());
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
		stage = build(canvas);
		setRefused(!stage);
	});
	stage = build(canvas);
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
export function parseColor(value: string): [number, number, number] {
	const scale = value.startsWith("rgb") ? 255 : 1;
	if (!(value.startsWith("rgb") || value.startsWith("color(srgb "))) {
		return [1, 0.31, 0];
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

/** The shader runs but leaves the fire empty: a driver fault. Checked once. */
function drawsNothing({ gl }: Stage, x: number, y: number): boolean {
	const pixel = new Uint8Array(4);
	gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
	return pixel[3] === 0;
}

function drawCpu(flame: Flame, now: number) {
	const avatar = flame.canvas.width / BOX_WIDTH;
	const cpu: CpuFlame = {
		color: flame.color,
		light,
		look: flame.look,
		seed: flame.seed,
		time: still ? 4 : now / 1000,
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

function draw(flame: Flame, now: number) {
	const { width, height } = flame.canvas;
	if (!(width > 0 && height > 0)) {
		return;
	}
	const target = getStage();
	if (!(target && drawGpu(target, flame, now))) {
		drawCpu(flame, now);
	}
	flame.drawn = now;
	flame.settled = true;
}

/** Returns false when WebGL turns out not to draw here. */
function drawGpu(target: Stage, flame: Flame, now: number): boolean {
	const { canvas, ctx, look } = flame;
	const { width, height } = canvas;
	const { gl, uniforms } = target;
	if (target.canvas.width < width || target.canvas.height < height) {
		target.canvas.width = Math.max(target.canvas.width, width);
		target.canvas.height = Math.max(target.canvas.height, height);
	}
	const avatar = width / BOX_WIDTH;
	gl.viewport(0, 0, width, height);
	gl.scissor(0, 0, width, height);
	gl.clear(gl.COLOR_BUFFER_BIT);
	gl.uniform2f(uniforms.uCenter, width / 2, (FLAME_BOX.below - 0.5) * avatar);
	gl.uniform1f(uniforms.uRadius, avatar / 2);
	// A still flame is the same picture every time it is drawn.
	gl.uniform1f(uniforms.uTime, still ? 4 : now / 1000);
	gl.uniform1f(uniforms.uSeed, flame.seed);
	gl.uniform3f(uniforms.uColor, ...flame.color);
	gl.uniform1f(uniforms.uHeight, look.height);
	gl.uniform1f(uniforms.uSpeed, look.speed);
	gl.uniform1f(uniforms.uPower, look.power);
	gl.uniform1f(uniforms.uSparks, look.sparks);
	gl.uniform1f(uniforms.uLight, light ? 1 : 0);
	gl.drawArrays(gl.TRIANGLES, 0, 3);
	if (!target.proven) {
		// Just above the avatar's rim there is always fire.
		const rim = (FLAME_BOX.below + 0.02) * avatar;
		if (drawsNothing(target, Math.round(width / 2), Math.round(rim))) {
			stage = null;
			setRefused(true);
			return false;
		}
		target.proven = true;
	}
	// WebGL counts rows from the bottom, the 2D canvas from the top.
	ctx.clearRect(0, 0, width, height);
	ctx.drawImage(
		target.canvas,
		0,
		target.canvas.height - height,
		width,
		height,
		0,
		0,
		width,
		height
	);
	return true;
}

/**
 * Repaint on the processor: the flames that waited longest first, each a few
 * times a second, and never so many in one frame that the page stutters.
 */
function tickCpu(now: number) {
	const due = [...flames]
		.filter(
			(flame) =>
				flame.visible &&
				(still ? !flame.settled : now - flame.drawn >= CPU_FRAME_MS)
		)
		.sort((a, b) => a.drawn - b.drawn)
		.slice(0, CPU_FLAMES_A_FRAME);
	const start = performance.now();
	for (const flame of due) {
		draw(flame, now);
		if (performance.now() - start > CPU_BUDGET_MS) {
			return;
		}
	}
}

/** A flame on screen has not been drawn yet as it is now. */
const unsettled = () =>
	[...flames].some((flame) => flame.visible && !flame.settled);

function tick(now: number) {
	frame = 0;
	const due = pace.step((now - lastTick) / 1000, unsettled()) !== null;
	lastTick = now;
	if (due && now - lastFrame >= MIN_FRAME_MS) {
		lastFrame = now;
		if (refused) {
			tickCpu(now);
		} else {
			for (const flame of flames) {
				if (flame.visible && !(still && flame.settled)) {
					draw(flame, now);
				}
			}
		}
	}
	schedule();
}

function schedule() {
	if (frame) {
		return;
	}
	for (const flame of flames) {
		if (flame.visible && !(still && flame.settled)) {
			frame = requestAnimationFrame(tick);
			return;
		}
	}
}

function repaint() {
	for (const flame of flames) {
		flame.color = readColor(flame.canvas);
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
}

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
		color: readColor(canvas),
		ctx,
		drawn: 0,
		look,
		// Spread the flames along the noise, so no two burn alike.
		seed: (seeds * 7.31) % 97,
		settled: false,
		visible: false,
	};
	flames.add(flame);
	markMode(canvas);
	const sized = new ResizeObserver(([entry]) => {
		const box = entry?.contentRect;
		if (!box) {
			return;
		}
		const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
		const width = Math.round(box.width * dpr);
		// Keep the shader's box exact, whatever the rounding of the layout.
		const height = Math.round((width * BOX_HEIGHT) / BOX_WIDTH);
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
			flame.settled = false;
			// Resizing empties the canvas: fill it before the next paint.
			if (flame.visible) {
				draw(flame, performance.now());
			}
		}
		schedule();
	});
	sized.observe(canvas);
	const seen = new IntersectionObserver(
		([entry]) => {
			flame.visible = entry?.isIntersecting ?? false;
			schedule();
		},
		{ rootMargin: "64px" }
	);
	seen.observe(canvas);
	return () => {
		sized.disconnect();
		seen.disconnect();
		flames.delete(flame);
	};
}
