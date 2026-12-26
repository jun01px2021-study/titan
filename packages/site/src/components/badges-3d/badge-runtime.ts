// Draws every 3D badge on a page with one WebGL context (BadgeStage), the way
// coin-runtime.ts draws the coins. Each badge is a 2D canvas; the stage
// renders it and copies the frame in. three.js and the stage load with the
// first badge that comes on screen, each model with the first badge that
// needs it. About 30 frames a second, and none at all while every badge is
// off screen or the tab is hidden. A still badge (reduced motion) is drawn
// once and again only when its size changes; a calm one (a grid of many)
// rests until the pointer is on it.
import { MOST_LOSSES, onContextLost } from "@hype/tf-stage";

import type { BadgeLook, BadgeModel, BadgeStage } from "./badge-stage";

/** About 30 frames a second is plenty for a slow sway. */
const FRAME_MS = 1000 / 30;
/** One sway left and right, seconds. */
const SWAY_SECONDS = 7;
/** How far it sways, radians. */
const SWAY = 0.3;
/** The rest pose of a still badge: a little turned, a little from above. */
const STILL_YAW = 0.28;
const STILL_PITCH = -0.1;
/** How far the pointer turns a badge, radians, and how fast it eases. */
const LEAN = 0.45;
const EASE = 0.18;

interface Entry {
	/** Rests in the still pose and moves only under the pointer. */
	calm: boolean;
	ctx: CanvasRenderingContext2D;
	/** It has been drawn at its current size (still badges stop there). */
	drawn: boolean;
	fit: number;
	h: number;
	lean: { x: number; y: number };
	look: BadgeLook;
	model: BadgeModel | null;
	onFail: () => void;
	onFirstFrame: () => void;
	phase: number;
	pointer: { x: number; y: number } | null;
	/** Turned by a drag (radians), on top of the sway. */
	spin: { x: number; y: number };
	/** A drag turned it since the last frame. */
	spun: boolean;
	started: boolean;
	still: boolean;
	stopped: boolean;
	visible: boolean;
	w: number;
}

const entries = new Set<Entry>();
let stage: Promise<BadgeStage | null> | null = null;
let raf = 0;
let last = 0;
let count = 0;
/** How often the browser took the stage's graphics away. */
let losses = 0;

function loadStage(): Promise<BadgeStage | null> {
	stage ??= import("./badge-stage")
		.then(({ BadgeStage: Stage }) => {
			if (losses > MOST_LOSSES) {
				return null;
			}
			const made = new Stage();
			onContextLost(made.canvas, startAgain);
			return made;
		})
		.catch(() => null);
	return stage;
}

/** The graphics are gone: every badge shows its 2D one while the ones on
 * screen ask for a new stage. */
function startAgain() {
	losses += 1;
	stage = null;
	for (const entry of entries) {
		entry.drawn = false;
		entry.model = null;
		entry.started = false;
		entry.onFail();
		if (entry.visible) {
			start(entry);
		}
	}
}

/** Turn and tilt of `e` at `now` (ms). */
function pose(e: Entry, now: number): [number, number] {
	if (e.still) {
		return [STILL_YAW + e.spin.x, STILL_PITCH + e.spin.y];
	}
	const target = e.pointer ?? { x: 0, y: 0 };
	e.lean.x += (target.x - e.lean.x) * EASE;
	e.lean.y += (target.y - e.lean.y) * EASE;
	const lean: [number, number] = [
		e.lean.x * LEAN + e.spin.x,
		e.lean.y * LEAN * 0.6 + e.spin.y,
	];
	if (e.calm) {
		return [STILL_YAW + lean[0], STILL_PITCH + lean[1]];
	}
	const t = (now / 1000 / SWAY_SECONDS) * Math.PI * 2 + e.phase;
	const sway = e.pointer ? 0 : 1;
	return [
		Math.sin(t) * SWAY * sway + lean[0],
		-0.06 + Math.sin(t * 0.77 + 1) * 0.05 * sway + lean[1],
	];
}

/** A calm badge still easing toward or away from the pointer. */
const easing = (e: Entry) =>
	e.pointer !== null || Math.abs(e.lean.x) + Math.abs(e.lean.y) > 0.004;

/**
 * Gives the canvas its size right before a frame, so a badge that is not
 * drawn in 3D yet holds no pixels, and a resized one is never blank.
 */
function fitCanvas({ ctx, h, w }: Entry) {
	const { canvas } = ctx;
	if (canvas.width !== w || canvas.height !== h) {
		canvas.width = w;
		canvas.height = h;
	}
}

/** It needs a frame now. */
function due(e: Entry): boolean {
	if (!(e.visible && e.model)) {
		return false;
	}
	if (!e.drawn || e.spun) {
		return true;
	}
	if (e.still) {
		return false;
	}
	return !e.calm || easing(e);
}

function tick(now: number) {
	raf = 0;
	if (document.hidden) {
		return;
	}
	const dueNow = [...entries].filter(due);
	if (dueNow.length === 0) {
		return;
	}
	raf = requestAnimationFrame(tick);
	if (now - last < FRAME_MS) {
		return;
	}
	last = now;
	stage?.then((s) => {
		if (!s) {
			return;
		}
		for (const e of dueNow) {
			if (!e.model || e.stopped) {
				continue;
			}
			const [yaw, pitch] = pose(e, now);
			fitCanvas(e);
			s.draw(e.model, e.ctx, e.w, e.h, yaw, pitch, e.fit);
			e.spun = false;
			if (!e.drawn) {
				e.drawn = true;
				e.onFirstFrame();
			}
		}
	});
}

function wake() {
	if (!raf && typeof requestAnimationFrame === "function") {
		raf = requestAnimationFrame(tick);
	}
}

if (typeof document !== "undefined") {
	document.addEventListener("visibilitychange", wake);
}

function start(entry: Entry) {
	entry.started = true;
	const mine = loadStage();
	mine
		.then((s) => {
			if (!s) {
				throw new Error("no WebGL");
			}
			return s.build(entry.look);
		})
		.then((model) => {
			if (entry.stopped || stage !== mine) {
				model.dispose();
				return;
			}
			entry.model = model;
			wake();
		})
		.catch(() => {
			// A stage that was lost while it was built: the badge is on the next one.
			if (stage !== mine) {
				return;
			}
			entries.delete(entry);
			if (!entry.stopped) {
				entry.onFail();
			}
		});
}

export interface LiveBadge {
	/** The box changed size: `w` x `h` device pixels. */
	resize: (w: number, h: number) => void;
	/** The pointer over the badge, -1 to 1 each way, or null when it left. */
	setPointer: (pointer: { x: number; y: number } | null) => void;
	setVisible: (visible: boolean) => void;
	stop: () => void;
	/** A drag turned it by `x` (yaw) and `y` (pitch) radians. */
	turn: (x: number, y: number) => void;
}

/**
 * Starts drawing the badge `look` into `canvas` (`w` x `h` device pixels)
 * while it is visible; its model loads the first time it is. `still` draws
 * one frame in the rest pose (reduced motion). `onFirstFrame` runs once the
 * first frame is in, `onFail` when WebGL or the model is not available or the
 * browser took the graphics away (then a first frame may follow again).
 */
export function addLiveBadge(
	canvas: HTMLCanvasElement,
	{
		calm = false,
		fit = 0.92,
		h,
		look,
		onFail,
		onFirstFrame,
		still,
		w,
	}: {
		calm?: boolean;
		fit?: number;
		h: number;
		look: BadgeLook;
		onFail: () => void;
		onFirstFrame: () => void;
		still: boolean;
		w: number;
	}
): LiveBadge {
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		onFail();
		return {
			resize: () => undefined,
			setPointer: () => undefined,
			setVisible: () => undefined,
			stop: () => undefined,
			turn: () => undefined,
		};
	}
	count += 1;
	const entry: Entry = {
		calm,
		ctx,
		drawn: false,
		fit,
		h,
		lean: { x: 0, y: 0 },
		look,
		model: null,
		onFail,
		onFirstFrame,
		// Badges side by side sway out of step, like things hung on a wall.
		phase: count * 2.39,
		pointer: null,
		spin: { x: 0, y: 0 },
		spun: false,
		started: false,
		still,
		stopped: false,
		visible: false,
		w,
	};
	entries.add(entry);
	return {
		resize: (nw, nh) => {
			if (nw === entry.w && nh === entry.h) {
				return;
			}
			entry.w = nw;
			entry.h = nh;
			entry.drawn = false;
			wake();
		},
		setPointer: (pointer) => {
			if (!entry.still) {
				entry.pointer = pointer;
				wake();
			}
		},
		setVisible: (visible) => {
			entry.visible = visible;
			if (visible && !entry.started) {
				start(entry);
			}
			if (visible) {
				wake();
			}
		},
		stop: () => {
			entry.stopped = true;
			entries.delete(entry);
			entry.model?.dispose();
			entry.model = null;
		},
		turn: (x, y) => {
			entry.spin.x += x;
			// Tipped over no further than a quarter turn either way.
			entry.spin.y = Math.max(-1.2, Math.min(1.2, entry.spin.y + y));
			entry.spun = true;
			wake();
		},
	};
}
