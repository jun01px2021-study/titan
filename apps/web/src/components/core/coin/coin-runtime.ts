// Draws every live currency on a page with one WebGL context (CoinStage).
// Each one is a 2D canvas; the stage renders the turning credits coin, lucky
// coin, gem or ticket once per frame size and copies it in. A kind is built
// in idle time, once, and its coins keep their still picture until then. The coinflip coin is
// drawn the same way, in poses of its own. three.js loads when the first live
// one comes on screen, so one far down a page costs its visitors nothing.
import { MOST_LOSSES, onContextLost } from "@hype/tf-stage";

import type { CoinStage, StageKind } from "./coin-scene";
import { coinGap, inIdle, sameFrames } from "./coin-share";

/** Seconds for one full turn: a steady, constant spin. */
export const TURN_SECONDS = 6;
/** The sweep light crosses the face every this many seconds... */
const SWEEP_EVERY = 5;
/** ...taking this long. */
const SWEEP_SECONDS = 1.4;

/**
 * Poses the stage for a live coin that does not turn with the others (the
 * coinflip coin). True asks for the very next frame: a fast move, drawn at
 * the screen's own rate.
 */
export type LivePose = (stage: CoinStage, now: number) => boolean;

interface Entry {
	/** It has asked for the stage and its kind. */
	asked: boolean;
	ctx: CanvasRenderingContext2D;
	drawn: boolean;
	kind: StageKind;
	onFail: () => void;
	onFirstFrame: () => void;
	pose: LivePose | null;
	px: number;
	/** Its kind is built, so it can be drawn. */
	ready: boolean;
	/** Its pose asked for the next frame. */
	rush: boolean;
	visible: boolean;
}

const entries = new Set<Entry>();
let stage: Promise<CoinStage | null> | null = null;
let raf = 0;
let last = 0;
/** What the last two steady frames took to draw, ms. */
let costs: [number, number] = [0, 0];
const built = new Map<StageKind, Promise<void>>();
/** How often the browser took the stage's graphics away. */
let losses = 0;

function loadStage(): Promise<CoinStage | null> {
	stage ??= import("./coin-scene")
		.then(({ CoinStage: Stage }) => {
			if (losses > MOST_LOSSES) {
				return null;
			}
			const made = new Stage({ kind: null, mapSize: 512 });
			onContextLost(made.canvas, startAgain);
			return made;
		})
		.catch(() => null);
	return stage;
}

/** The graphics are gone: every coin shows its still picture while the ones
 * on screen ask for a new stage. */
function startAgain() {
	losses += 1;
	stage = null;
	built.clear();
	for (const entry of entries) {
		entry.asked = false;
		entry.drawn = false;
		entry.ready = false;
		entry.onFail();
		if (entry.visible) {
			load(entry);
		}
	}
}

/** Gets the stage and the coin's kind, then has the coin drawn. */
function load(entry: Entry) {
	entry.asked = true;
	const mine = loadStage();
	mine
		.then((s) => {
			if (!s) {
				throw new Error("no WebGL");
			}
			return buildKind(s, entry.kind);
		})
		.then(() => {
			if (stage === mine) {
				entry.ready = true;
				wake();
			}
		})
		.catch(() => {
			// A stage that was lost while it was built: the coin is on the next one.
			if (stage === mine) {
				entries.delete(entry);
				entry.onFail();
			}
		});
}

/** Builds `kind` in idle time: its textures, then its shaders. Once. */
function buildKind(s: CoinStage, kind: StageKind): Promise<void> {
	const known = built.get(kind);
	if (known) {
		return known;
	}
	const building = inIdle(s.build(kind)).then(() => s.warm(kind));
	built.set(kind, building);
	return building;
}

/**
 * Turn (radians past the rest pose) and sweep at `now` (ms), shared by
 * every live currency so they all turn together, round and round.
 */
export function coinPose(now: number): { turn: number; sweep: number } {
	const t = Math.max(0, now) / 1000;
	const turn = ((t % TURN_SECONDS) / TURN_SECONDS) * Math.PI * 2;
	const s = (t % SWEEP_EVERY) / SWEEP_SECONDS;
	return { sweep: s <= 1 ? s : -1, turn };
}

/** Draws one frame of each of `due`; coins that look the same share it. */
function drawFrame(s: CoinStage, due: Entry[], now: number) {
	const { turn, sweep } = coinPose(now);
	for (const group of sameFrames(due)) {
		const [first] = group;
		s.use(first.kind);
		if (first.pose) {
			first.rush = first.pose(s, now);
		} else {
			s.turn(turn, sweep);
		}
		for (const e of group) {
			const { canvas } = e.ctx;
			if (canvas.width !== e.px || canvas.height !== e.px) {
				canvas.width = e.px;
				canvas.height = e.px;
			}
			if (e === first) {
				s.draw(e.ctx, e.px);
			} else {
				s.copy(e.ctx, e.px);
			}
			if (!e.drawn) {
				e.drawn = true;
				e.onFirstFrame();
			}
		}
	}
}

function tick(now: number) {
	raf = 0;
	const shown = [...entries].filter((e) => e.visible && e.ready);
	if (shown.length === 0 || document.hidden) {
		return;
	}
	raf = requestAnimationFrame(tick);
	// The steady turn is drawn about 30 times a second, less often where a
	// frame is dear; a coin in a fast move of its own on every frame.
	const steady = now - last >= coinGap(Math.min(...costs));
	if (steady) {
		last = now;
	}
	const due = steady ? shown : shown.filter((e) => e.rush);
	if (due.length === 0) {
		return;
	}
	stage?.then((s) => {
		if (!s) {
			return;
		}
		s.fit(Math.max(...shown.map((e) => e.px)));
		const began = performance.now();
		drawFrame(s, due, now);
		if (steady) {
			costs = [costs[1], performance.now() - began];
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

/**
 * Starts drawing the turning `kind` into `canvas` (`px` device pixels
 * square) while it is visible. `onFirstFrame` runs once the first frame is
 * in, `onFail` when WebGL is not available or was taken away (then a first
 * frame may follow again); both come only once it has been visible, which is
 * when three.js loads. With `pose` the coin does not
 * turn with the others: `pose` sets the stage before each of its frames.
 * Returns the controls.
 */
export function addLiveCoin(
	canvas: HTMLCanvasElement,
	px: number,
	onFirstFrame: () => void,
	onFail: () => void,
	kind: StageKind = "credits",
	pose: LivePose | null = null
): { setVisible: (visible: boolean) => void; stop: () => void } {
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		onFail();
		return { setVisible: () => undefined, stop: () => undefined };
	}
	const entry: Entry = {
		asked: false,
		ctx,
		drawn: false,
		kind,
		onFail,
		onFirstFrame,
		pose,
		px,
		ready: false,
		rush: false,
		visible: false,
	};
	entries.add(entry);
	return {
		setVisible: (visible) => {
			entry.visible = visible;
			if (!visible) {
				return;
			}
			if (entry.asked) {
				wake();
			} else {
				load(entry);
			}
		},
		stop: () => {
			entries.delete(entry);
		},
	};
}
