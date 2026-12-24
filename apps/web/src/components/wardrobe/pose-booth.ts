// The pictures of the poses (#1968): one hidden 3D stage draws them one after
// the other, a still of each and for the ones that move a row of pictures, so
// a wall of moving tiles costs one 3D canvas and plays without any 3D. The
// stage closes itself when nothing is left to draw, and opens again when a new
// tile asks. Whether it may start is decided in pose-tile.tsx.
import {
	createPoseStage,
	hasWebGL,
	type MercSpec,
	type PoseStage,
	type PoseTake,
} from "@hype/tf-stage";

import { reelParts, stillFrame } from "./pose-reel";

/** The sides of a tile's square pictures, in pixels: in a slot or the picker,
 * and on a shop card. A moving one is drawn smaller: there are many of it. */
const SIZES = {
	large: { reel: 256, still: 384 },
	small: { reel: 160, still: 192 },
} as const;
export type PoseSize = keyof typeof SIZES;

const STAGE_SIZE = SIZES.large.still;
/** How long the idle stage keeps its place before it is put away. */
const CLOSE_AFTER_MS = 4000;
/** Pictures of a moving pose drawn before the page gets its next frame. */
const PER_FRAME = 3;
/** The rows kept for a tile that comes back, by their pixels: 64 MB. */
const KEPT_PIXELS = 16_000_000;

export interface Reel {
	/** Draws one of its pictures on a canvas of `side` pixels square. */
	draw: (pen: CanvasRenderingContext2D, frame: number) => void;
	frames: number;
	side: number;
}

/** Gets null when there is no 3D stage. */
type Job = (booth: Booth | null) => Promise<void>;
interface Booth {
	canvas: HTMLCanvasElement;
	stage: PoseStage;
}

const stills = new Map<string, Promise<string | null>>();
/** The last used at the end. */
const reels = new Map<string, Reel>();
/** The rows being waited for, with who still wants each. */
const asked = new Map<
	string,
	{ reel: Promise<Reel | null>; wanted: (() => boolean)[] }
>();
/** Stills go first: every tile has a picture before any moves. */
const line: { reels: Job[]; stills: Job[] } = { reels: [], stills: [] };
let booth: Promise<Booth | null> | null = null;
let working = false;
let closing: number | undefined;

const nextFrame = () =>
	new Promise<void>((resolve) => {
		requestAnimationFrame(() => resolve());
	});

function openBooth(): Promise<Booth | null> {
	if (!booth) {
		const canvas = document.createElement("canvas");
		booth = createPoseStage(canvas, STAGE_SIZE)
			.then((stage): Booth => ({ canvas, stage }))
			.catch(() => null);
	}
	return booth;
}

function closeBooth() {
	booth?.then((open) => open?.stage.dispose());
	booth = null;
}

async function work() {
	if (working) {
		return;
	}
	working = true;
	window.clearTimeout(closing);
	const open = await openBooth();
	for (
		let job = line.stills.shift() ?? line.reels.shift();
		job;
		job = line.stills.shift() ?? line.reels.shift()
	) {
		// biome-ignore lint/performance/noAwaitInLoops: one stage draws them in turn
		await job(open);
	}
	working = false;
	closing = window.setTimeout(closeBooth, CLOSE_AFTER_MS);
}

/** Puts a picture in line; null when it could not be drawn. */
function draw<T>(
	jobs: Job[],
	picture: (booth: Booth) => Promise<T | null>
): Promise<T | null> {
	if (!hasWebGL()) {
		return Promise.resolve(null);
	}
	return new Promise((resolve) => {
		jobs.push((open) =>
			(open ? picture(open) : Promise.resolve<T | null>(null))
				.catch(() => null)
				.then(resolve)
		);
		work().catch(() => resolve(null));
	});
}

const stand = ({ stage }: Booth, spec: MercSpec, moves: boolean) =>
	stage.take(spec, (seconds) => reelParts(seconds, moves));

/** Draws picture `frame` of a take, and copies it to a place on `pen`. */
function copy(
	{ canvas }: Booth,
	take: PoseTake,
	frame: number,
	pen: CanvasRenderingContext2D,
	[x, y, side]: readonly [number, number, number]
) {
	take.draw(take.parts[frame] ?? 0);
	pen.drawImage(canvas, x, y, side, side);
}

const sheetOf = (width: number, height: number) => {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	return { canvas, pen: canvas.getContext("2d") };
};

const keyOf = (spec: MercSpec, size: PoseSize) => JSON.stringify([size, spec]);

/** The still of a pose, as an address an img can show; the same one is drawn
 * once a visit. Null where 3D cannot be drawn. */
export function stillOf(
	spec: MercSpec,
	size: PoseSize,
	moves: boolean
): Promise<string | null> {
	const key = keyOf(spec, size);
	const known = stills.get(key);
	if (known) {
		return known;
	}
	const still = draw(line.stills, async (open) => {
		const side = SIZES[size].still;
		const { canvas, pen } = sheetOf(side, side);
		const take = await stand(open, spec, moves);
		if (!(take && pen)) {
			return null;
		}
		// Seen from where the moving one is, so nothing jumps when it starts.
		copy(open, take, stillFrame(take.parts.length), pen, [0, 0, side]);
		const blob = await new Promise<Blob | null>((resolve) => {
			canvas.toBlob(resolve, "image/webp", 0.9);
		});
		return blob ? URL.createObjectURL(blob) : null;
	}).then((url) => {
		if (!url) {
			// The next tile with it may try again.
			stills.delete(key);
		}
		return url;
	});
	stills.set(key, still);
	return still;
}

/** Keeps a row for the next time, and lets go of the ones used longest ago. */
function keep(key: string, reel: Reel) {
	reels.delete(key);
	reels.set(key, reel);
	const pixels = ({ frames, side }: Reel) => frames * side * side;
	let total = [...reels.values()].reduce((sum, one) => sum + pixels(one), 0);
	for (const [old, one] of reels) {
		if (total <= KEPT_PIXELS || old === key) {
			return;
		}
		reels.delete(old);
		total -= pixels(one);
	}
}

async function drawReel(
	open: Booth,
	spec: MercSpec,
	side: number,
	wanted: () => boolean
): Promise<Reel | null> {
	const take = wanted() ? await stand(open, spec, true) : null;
	const frames = take?.parts.length ?? 0;
	const across = Math.ceil(Math.sqrt(frames));
	const { canvas, pen } = sheetOf(
		across * side,
		Math.ceil(frames / Math.max(across, 1)) * side
	);
	if (!(take && pen) || frames < 2) {
		return null;
	}
	const place = (frame: number) =>
		[(frame % across) * side, Math.floor(frame / across) * side] as const;
	for (let frame = 0; frame < frames; frame += 1) {
		if (frame % PER_FRAME === 0) {
			// biome-ignore lint/performance/noAwaitInLoops: the page goes on between them
			await nextFrame();
			if (!wanted()) {
				return null;
			}
		}
		copy(open, take, frame, pen, [...place(frame), side]);
	}
	return {
		draw(to, frame) {
			to.clearRect(0, 0, side, side);
			to.drawImage(canvas, ...place(frame), side, side, 0, 0, side, side);
		},
		frames,
		side,
	};
}

/** The pictures of a pose that moves. Null when it does not, when it cannot
 * be drawn, or when nobody `wanted` it any more by the time it was its turn. */
export function reelOf(
	spec: MercSpec,
	size: PoseSize,
	wanted: () => boolean
): Promise<Reel | null> {
	const key = keyOf(spec, size);
	const known = reels.get(key);
	if (known) {
		keep(key, known);
		return Promise.resolve(known);
	}
	const waiting = asked.get(key);
	if (waiting) {
		waiting.wanted.push(wanted);
		return waiting.reel;
	}
	const askers = [wanted];
	const reel = draw(line.reels, (open) =>
		drawReel(open, spec, SIZES[size].reel, () => askers.some((ask) => ask()))
	).then((drawn) => {
		asked.delete(key);
		if (drawn) {
			keep(key, drawn);
		}
		return drawn;
	});
	asked.set(key, { reel, wanted: askers });
	return reel;
}
