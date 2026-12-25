// Draws every live currency on a page with one WebGL context (CoinStage).
// Each one is a 2D canvas; the stage renders the turning credits coin, lucky
// coin, gem or ticket once per frame size and copies it in. The coinflip coin is
// drawn the same way, in poses of its own. three.js loads when the first live
// one comes on screen, so one far down a page costs its visitors nothing.
import type { CoinStage, StageKind } from "./coin-scene";

/** Seconds for one full turn: a steady, constant spin. */
export const TURN_SECONDS = 6;
/** The sweep light crosses the face every this many seconds... */
const SWEEP_EVERY = 5;
/** ...taking this long. */
const SWEEP_SECONDS = 1.4;
/** About 30 frames a second is plenty for a steady turn. */
const FRAME_MS = 1000 / 30;

/**
 * Poses the stage for a live coin that does not turn with the others (the
 * coinflip coin). True asks for the very next frame: a fast move, drawn at
 * the screen's own rate.
 */
export type LivePose = (stage: CoinStage, now: number) => boolean;

interface Entry {
	ctx: CanvasRenderingContext2D;
	drawn: boolean;
	kind: StageKind;
	onFirstFrame: () => void;
	pose: LivePose | null;
	px: number;
	/** Its pose asked for the next frame. */
	rush: boolean;
	visible: boolean;
}

const entries = new Set<Entry>();
let stage: Promise<CoinStage | null> | null = null;
let raf = 0;
let last = 0;

function loadStage(): Promise<CoinStage | null> {
	stage ??= import("./coin-scene")
		.then(({ CoinStage: Stage }) => new Stage({ mapSize: 512 }))
		.catch(() => null);
	return stage;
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

/** Draws one frame of each of `due`, kind by kind. */
function drawFrame(s: CoinStage, due: Entry[], now: number) {
	const { turn, sweep } = coinPose(now);
	for (const kind of new Set(due.map((e) => e.kind))) {
		s.use(kind);
		for (const e of due.filter((d) => d.kind === kind)) {
			if (e.pose) {
				e.rush = e.pose(s, now);
			} else {
				s.turn(turn, sweep);
			}
			s.draw(e.ctx, e.px);
			if (!e.drawn) {
				e.drawn = true;
				e.onFirstFrame();
			}
		}
	}
}

function tick(now: number) {
	raf = 0;
	const shown = [...entries].filter((e) => e.visible);
	if (shown.length === 0 || document.hidden) {
		return;
	}
	raf = requestAnimationFrame(tick);
	// The steady turn is drawn about 30 times a second; a coin in a fast
	// move of its own on every frame in between as well.
	const steady = now - last >= FRAME_MS;
	if (steady) {
		last = now;
	}
	const due = steady ? shown : shown.filter((e) => e.rush);
	if (due.length === 0) {
		return;
	}
	stage?.then((s) => {
		if (s) {
			drawFrame(s, due, now);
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
 * in, `onFail` when WebGL is not available; both come only once it has been
 * visible, which is when three.js loads. With `pose` the coin does not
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
	canvas.width = px;
	canvas.height = px;
	const entry: Entry = {
		ctx,
		drawn: false,
		kind,
		onFirstFrame,
		pose,
		px,
		rush: false,
		visible: false,
	};
	entries.add(entry);
	let asked = false;
	const load = () => {
		asked = true;
		loadStage().then((s) => {
			if (!s) {
				entries.delete(entry);
				onFail();
				return;
			}
			wake();
		});
	};
	return {
		setVisible: (visible) => {
			entry.visible = visible;
			if (!visible) {
				return;
			}
			if (asked) {
				wake();
			} else {
				load();
			}
		},
		stop: () => {
			entries.delete(entry);
		},
	};
}
